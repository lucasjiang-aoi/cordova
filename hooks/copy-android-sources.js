/** Module that copies a java source to the target location before build phase */
const fs = require('node:fs')
const path = require('node:path')

/**
 * Copies java source file to build folder
 * @param {{
 * hook: string,
 * scriptLocation: string,
 * cmdLine: string,
 * opts: {
 * projectRoot: string,
 * cordova: {
 * platforms: string[],
 * plugins: string[],
 * version: string
 * },
 * plugin: {
 * id: string,
 * pluginInfo: {},
 * platform: string,
 * dir: string
 * }
 * }
 * cordova: {}
 * }} context Cordova context
 */
function copySource(context) {
    const root = context.opts.projectRoot
    const srcFile = path.join(root, 'src', 'android', 'MainActivity.java')
    const destDir = path.join(root, 'platforms', 'android', 'app', 'src', 'main', 'java', 'ovh', 'serial30', 'rv60bible')
    const destFile = path.join(destDir, 'MainActivity.java')
    if (fs.existsSync(srcFile)) {
        if (!fs.existsSync(destDir))
            fs.mkdirSync(destDir, { recursive: true })
        fs.copyFileSync(srcFile, destFile)
        console.log('Java file copied to build folder')
    }
}

module.exports = copySource;