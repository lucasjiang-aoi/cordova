/** Wait for the deviceready event before using any of Cordova's device APIs. */
document.addEventListener('deviceready', onDeviceReady, false);

/** Called when cordova has initialized successfully */
function onDeviceReady() {
    console.log('Running cordova-' + cordova.platformId + '@' + cordova.version)
    console.log('Cordova file', cordova.file)
    console.log(DynamicColor)
    initSources()
}

/**
 * Init databases with the sources from assets folder after copy them to a writable location.
 * Prevents overwrites if sources already present.
 */
function initSources() {
    window.resolveLocalFileSystemURL(
        cordova.file.applicationDirectory + 'www/assets/databases/',
        (wwwAssetsDatabases) => {
            const reader = wwwAssetsDatabases.createReader()
            reader.readEntries(
                (sqliteFiles) => {
                    if (sqliteFiles.length > 0) {
                        window.resolveLocalFileSystemURL(cordova.file.applicationStorageDirectory, (appDataDir) => {
                            appDataDir.getDirectory(
                                'databases',
                                { create: true, exclusive: false },
                                (databasesDir) => {
                                    for (const dbFile of sqliteFiles) {
                                        databasesDir.getFile(
                                            dbFile.name,
                                            { create: false },
                                            (presentEntry) => { /* source present -> init sqlite -> but avoid sqlite duplicates */
                                                openSqliteDB(presentEntry.name)
                                                    .then(db => {
                                                        if (!databases[dbFile.name.split('.')[0]])
                                                            databases[dbFile.name.split('.')[0]] = db
                                                    })
                                                    .catch(error => { onError('db operation', error) })
                                            },
                                            (error) => { /* database source missing -> copy sources -> init sqlite */
                                                if (error.code === FileError.NOT_FOUND_ERR || error.code === FileError.INVALID_MODIFICATION_ERR)
                                                    dbFile.copyTo(
                                                        databasesDir,
                                                        dbFile.name,
                                                        (successEntry) => {
                                                            console.log(`File copied to (${successEntry.nativeURL})`)
                                                            openSqliteDB(successEntry.name)
                                                                .then(db => { databases[dbFile.name.split('.')[0]] = db })
                                                                .catch(error => { onError('db operation', error) })
                                                        },
                                                        (error) => { onError('file copy', error) }
                                                    )
                                            }
                                        )
                                    }
                                },
                                (error) => { onError('dir creation', error) }
                            )
                        })
                    } else console.log(`Folder ${wwwAssetsDatabases.name} is empty`)
                },
                (error) => { onError('file access', error) }
            )
        },
        (error) => { onError('file access', error) }
    )
}

/** 
 * Logs errors to console
 * @param {string} type Brief type of error
 * @param {any} error Error object
 */
function onError(type, error) { console.error(`Operation (${type}) error`, error) }

/**
 * Opens a new SQLite file connection. Checks for previous instances for the given file and resolves them
 * instead of creating multiple connections 
 * @param {string} fileName SQLite file name to open
 * @returns {Promise<SQLitePlugin.Database>} Promise containing a database object to perform operations
 */
function openSqliteDB(fileName) {
    return new Promise((resolve, reject) => {
        const cnx = databases[fileName.split('.')[0]]
        if (cnx) {
            console.log(`Source (${fileName}) connected already`)
            resolve(cnx)
            return
        }
        window.sqlitePlugin.openDatabase(
            { name: fileName, location: 'default' },
            (db) => { resolve(db) },
            (error) => { reject({ type: 'db access', error: error }) }
        )
    })
}

/**
 * Iterates over result set rows to store them as objects in an array. Afterwards resolves the Promise with this array.
 * @param {SQLitePlugin.Transaction} tx Current transaction
 * @param {SQLitePlugin.Results} result Query result set
 * @param {(value: any) => void} resolve Promise resolve callback
 */
function handleQueryResult(tx, result, resolve) {
    const rowsData = []
    for (let i = 0; i < result.rows.length; i++)
        rowsData.push(result.rows.item(i))
    resolve(rowsData)
}

/**
 * Handles result info after a query exec and resolves the Promise with that info
 * @param {SQLitePlugin.Transaction} tx Current transaction
 * @param {SQLitePlugin.Results} result Exec result set
 * @param {(value: any) => void} resolve Promise resolve callback
 */
function handleExecResult(tx, result, resolve) { resolve({ msg: `Operation success`, changes: result.rowsAffected }) }

/**
 * Handles database operation failure and rejects the Promise with the error
 * @param {SQLitePlugin.Transaction} tx Current transaction
 * @param {Error} error Operation error info
 * @param {(reason?: any) => void} reject Promise reject callback
 */
function handleDBError(tx, error, reject) {
    onError('db operation', error)
    reject({ type: 'db operation', error: error })
}

/**
 * Retrieves the fragment of book name from the `searchFor` value
 * @param {string} searchFor Value to search for
 * @returns {string} Validated fragment corresponding to a book name
 */
function splitBookName(searchFor) {
    const numberInBookName = Number.parseInt(searchFor.split(' ')[0])
    if (Number.isFinite(numberInBookName)) // searchFor is like '1 Sam...'
        return numberInBookName + ' ' + searchFor.split(' ')[1]
    else // searchFor is like 'gen 4...'
        return searchFor.split(' ')[0]
}

/**
 * Searches for matching books
 * @param {string} versionId Bible version ID
 * @param {string} ifBook Validated fragment corresponding to a book name
 * @returns {Promise<JSON[]>} Promise containing a JSON array of matching books
 */
async function resultOfBooks(versionId, ifBook) {
    return new Promise((resolve, reject) => {
        databases[versionId].transaction(tx => {
            const success = (tx, result) => handleQueryResult(tx, result, resolve)
            const failure = (tx, error) => handleDBError(tx, error, reject)
            tx.executeSql(queries.fastBooks, [`%${ifBook}%`], success, failure)
        })
    })
}

/**
 * Searches for matching verses
 * @param {string} versionId Bible version ID
 * @param {string} ifBook Validated fragment corresponding to a book name
 * @param {number} ifChapter Bible book's chapter ID
 * @returns {Promise<JSON[]>} Promise containing a JSON array of matching verses
 */
async function resultOfVerses(versionId, ifBook, ifChapter) {
    return new Promise((resolve, reject) => {
        databases[versionId].transaction(tx => {
            const success = (tx, result) => handleQueryResult(tx, result, resolve)
            const failure = (tx, error) => handleDBError(tx, error, reject)
            tx.executeSql(queries.fastChapterVerses, [`%${ifBook}%`, ifChapter], success, failure)
        })
    })
}

/**
 * Searches for matching keywords
 * @param {string} versionId Bible version ID
 * @param {string} ifText Keywords to look for
 * @returns {Promise<JSON[]>} Promise containing a JSON array of matching full bible quotes
 */
async function resultOfText(versionId, ifText) {
    return new Promise((resolve, reject) => {
        databases[versionId].transaction(tx => {
            const success = (tx, result) => handleQueryResult(tx, result, resolve)
            const failure = (tx, error) => handleDBError(tx, error, reject)
            tx.executeSql(queries.fastText, [`%${ifText}%`], success, failure)
        })
    })
}

/** Dictionary of database objects to perform operations with @type {{[dbID: string]: SQLitePlugin.Database}} */
const databases = {}

/** App queries */
const queries = {
    getBibles: 'SELECT bible_key AS id, lang, display_name AS name, version_year AS year FROM bibles',
    /** @param {string} bible_key Bible version ID */
    getBibleInfo: 'SELECT bible_key AS id, lang, display_name AS name, version_year AS year FROM bibles WHERE bible_key = ?',
    books: 'SELECT book_id AS bookId, book_name AS name, book_abr AS abr, chapter_count AS chapterCount, book_testament AS testament, book_order_in_testament AS bookOrdinal, book_author AS author, book_written_year AS date FROM books',
    /** @param {number} book_id Bible book ID */
    getBook: 'SELECT book_id AS bookId, book_name AS name, book_abr AS abr, chapter_count AS chapterCount, book_testament AS testament, book_order_in_testament AS bookOrdinal, book_author AS author, book_written_year AS date FROM books where book_id = ?',
    /** @param {number} book_id Bible book ID @param {number} chapter_id Bible book's chapter ID */
    verses: 'SELECT verse_id AS verseId, book_id AS bookId, chapter_id AS chapterId, verse_ordinal AS verseOrdinal, verse_text AS text, marked_favourite AS isFavourite, colored_as AS color FROM verses WHERE book_id = ? AND chapter_id = ?',
    getFavourites: 'SELECT v.verse_id AS verseId, v.book_id AS bookId, v.chapter_id AS chapterId, v.verse_ordinal AS verseOrdinal, v.verse_text AS text, v.marked_favourite AS isFavourite, v.colored_as AS color, b.book_name AS bookName FROM verses AS v, books AS b WHERE v.colored_as NOT LIKE "normal" AND v.book_id = b.book_id',
    /** @param {number} marked_favourite `1` or `0` @param {string} colored_as `normal`, `favourite` or `color1,2,3,4` @param {number} verse_id Bible verse ID  @param {number} book_id Bible book ID @param {number} chapter_id Bible book's chapter ID @param {number} verse_ordinal Bible book's chapter's verse ID */
    setFavourite: 'UPDATE verses SET marked_favourite = ?, colored_as = ? WHERE verse_id = ? AND book_id = ? AND chapter_id = ? AND verse_ordinal = ?',
    /** @param {string} colored_as `normal`, `favourite` or `color1,2,3,4` @param {number} verse_id Bible verse ID  @param {number} book_id Bible book ID @param {number} chapter_id Bible book's chapter ID @param {number} verse_ordinal Bible book's chapter's verse ID */
    setColors: 'UPDATE verses SET colored_as = ? WHERE verse_id = ? AND book_id = ? AND chapter_id = ? AND verse_ordinal = ?',
    /** @param {string} book_name_for_search Bible book name fragment enclosed by percent symbols (ex. `%fragment%`) */
    fastBooks: 'SELECT book_id AS bookId, book_name AS bookName FROM books WHERE book_name_for_search LIKE ?',
    /** @param {string} book_name_for_search Bible book name fragment enclosed by percent symbols (ex. `%fragment%`) @param {number} chapter_id Bible book's chapter ID */
    fastChapterVerses: 'SELECT b.book_id AS bookId, b.book_name AS bookName, v.chapter_id AS chapterId, v.verse_ordinal AS verseOrdinal, v.verse_text AS text FROM books AS b, verses AS v WHERE b.book_id = v.book_id AND b.book_name_for_search LIKE ? AND v.chapter_id = ?',
    /** @param {string} verse_text_for_search Value to search for in whole bible enclosed by percent symbols (ex. `%keywords%`). Must be `5+` characters long */
    fastText: 'SELECT b.book_id AS bookId, b.book_name AS bookName, v.chapter_id AS chapterId, v.verse_ordinal AS verseOrdinal, v.verse_text AS text FROM books AS b, verses AS v WHERE b.book_id = v.book_id AND v.verse_text_for_search LIKE ?',
    /** @param {number} version_id Bible version ID @param {number} verse_id Bible verse ID @param {string} verse_content Bible verse text @param {number} error_type_id `1,2,3` */
    addVerseError: 'INSERT INTO verse_errors (version_id, verse_id, verse_content, error_type_id) VALUES (?, ?, ?, ?)',
    /** @param {number} error_type_id `4,5` @param {string} extra_msg Comment on the app error */
    addAppError: 'INSERT INTO app_errors (error_type_id, extra_msg) VALUES (?, ?)',
}

/** Wrapper for sqlite operations which angular works with */
const apacheCdv = {
    versions: async () => {
        return new Promise((resolve, reject) => {
            databases['bible-versions'].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.getBibles, [], success, failure)
            })
        })
    },
    getVersion: async (versionId) => {
        return new Promise((resolve, reject) => {
            databases['bible-versions'].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.getBibleInfo, [versionId], success, failure)
            })
        })
    },
    books: async (versionId) => {
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.books, [], success, failure)
            })
        })
    },
    getBook: async (versionId, bookId) => {
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.getBook, [bookId], success, failure)
            })
        })
    },
    verses: async (versionId, bookId, chapterId) => {
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.verses, [bookId, chapterId], success, failure)
            })
        })
    },
    getFavourites: async (versionId) => {
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const success = (tx, result) => handleQueryResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.getFavourites, [], success, failure)
            })
        })
    },
    setFavourite: async (versionId, verseBody) => {
        verseBody.color = verseBody.isFavourite === 1 ? 'favourite' : 'normal'
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const { verseId, bookId, chapterId, verseOrdinal, isFavourite, color } = verseBody
                const success = (tx, result) => handleExecResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.setFavourite, [isFavourite, color, verseId, bookId, chapterId, verseOrdinal], success, failure)
            })
        })
    },
    setColors: async (versionId, verseBody) => {
        if (verseBody.isFavourite) {
            console.warn(`Verse ${verseBody.verseId} is a favourite. Cannot change highlight color.`)
            throw new Error('Invalid argument', { cause: `Verse ${verseBody.verseId} is a favourite. Cannot change highlight color.`, status: 422 })
        }
        return new Promise((resolve, reject) => {
            databases[versionId].transaction(tx => {
                const { verseId, bookId, chapterId, verseOrdinal, color } = verseBody
                const success = (tx, result) => handleExecResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(queries.setColors, [color, verseId, bookId, chapterId, verseOrdinal], success, failure)
            })
        })
    },
    fastSearch: async (versionId, lookupValue) => {
        let result = []
        /** @type {string} */
        const searchFor = lookupValue.searchFor
        if (!searchFor.trim()) return new Promise((resolve, reject) => { resolve(result) }) // RETURN emply []
        const ifBook = splitBookName(searchFor)//searchFor.split(' ')[0]
        const availBooks = await resultOfBooks(versionId, ifBook)
        if (!searchFor.startsWith('+') && availBooks.length) { // There is books
            const ifChapter = Number.parseInt(searchFor.substring(ifBook.length).trim().split(':')[0])
            if (Number.isFinite(ifChapter)) { // query for a chapter's verses
                const availVerses = await resultOfVerses(versionId, ifBook, ifChapter)
                if (availVerses.length) { // There is verses
                    result = availVerses
                    const ifVerse = Number.parseInt(searchFor.substring(ifBook.length).trim().split(':')[1])
                    if (Number.isFinite(ifVerse)) { // There is full bible quote
                        const bibleQuote = availVerses.find(row => row.verseOrdinal === ifVerse)
                        result = [bibleQuote]
                        return new Promise((resolve, reject) => { resolve(result) }) // RETURN bible quote (bookId, chapterId, verseOrdinal)
                    }
                    return new Promise((resolve, reject) => { resolve(result) }) // RETURN verses of book-chapter (bookId, chapterId, verseOrdinal)[]
                } else { // there is NOT verses for that chapter
                    result = availBooks
                    return new Promise((resolve, reject) => { resolve(result) }) // RETURN books (bookId)[]
                }
            } else { // just return the books
                result = availBooks
                return new Promise((resolve, reject) => { resolve(result) }) // RETURN books (bookId)[]
            }
        } else { // then search for verse plain text
            if (searchFor.length < 6) return new Promise((resolve, reject) => { resolve(result) }) // RETURN emply []
            const text = searchFor.startsWith('+') ? searchFor.substring(1) : searchFor
            const availTexts = await resultOfText(versionId, text)
            result = availTexts
            return new Promise((resolve, reject) => { resolve(result) }) // RETURN texts (bookId, chapterId, verseOrdinal, text)[]
        }
    },
    setError: async (clientReport) => {
        return new Promise((resolve, reject) => {
            databases['tips-and-errors'].transaction(tx => {
                const success = (tx, result) => handleExecResult(tx, result, resolve)
                const failure = (tx, error) => handleDBError(tx, error, reject)
                tx.executeSql(
                    clientReport.errorTypeId <= 3 ? queries.addVerseError : queries.addAppError,
                    clientReport.errorTypeId <= 3 ?
                        [clientReport.versionId, clientReport.verseId, clientReport.verseContent, clientReport.errorTypeId] :
                        [clientReport.errorTypeId, clientReport.extraMsg],
                    success,
                    failure
                )
            })
        })
    },
    closeAll: () => { /* plugin handles native closure */ },
}

// Adds sqlite wrapper for angular to work with in the global window object
if (!window.apacheCdv) { window.apacheCdv = apacheCdv }
