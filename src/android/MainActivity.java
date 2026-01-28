/*
       Licensed to the Apache Software Foundation (ASF) under one
       or more contributor license agreements.  See the NOTICE file
       distributed with this work for additional information
       regarding copyright ownership.  The ASF licenses this file
       to you under the Apache License, Version 2.0 (the
       "License"); you may not use this file except in compliance
       with the License.  You may obtain a copy of the License at

         http://www.apache.org/licenses/LICENSE-2.0

       Unless required by applicable law or agreed to in writing,
       software distributed under the License is distributed on an
       "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
       KIND, either express or implied.  See the License for the
       specific language governing permissions and limitations
       under the License.
 */

package ovh.serial30.rv60bible;

import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;

import com.google.android.material.color.DynamicColors;
import org.apache.cordova.*;

public class MainActivity extends CordovaActivity
{
    public static String TAG = "MainActivity";

    @Override
    public void onCreate(Bundle savedInstanceState)
    {
        // Apply dynamic colors to all activities
        DynamicColors.applyToActivitiesIfAvailable(getApplication());

        super.onCreate(savedInstanceState);

        // enable Cordova apps to be started in the background
        Bundle extras = getIntent().getExtras();
        if (extras != null && extras.getBoolean("cdvStartInBackground", false)) {
            moveTaskToBack(true);
        }

        // Set by <content src="index.html" /> in config.xml
        loadUrl(launchUrl);

        // Enabling zoom function in app (appView - variable comes from CordovaActivity.java)
        WebView webView = (WebView) appView.getEngine().getView();
        WebSettings settings = webView.getSettings();
        settings.setBuiltInZoomControls(true);
        settings.setSupportZoom(true);
        settings.setDisplayZoomControls(false);

        // Adjusting web-view font size if the User has bigger system font size set // 85 -> zoom(150)
        int zoom = settings.getTextZoom();
        int zoomFix = zoom > 160 ? 82 : zoom >= 150 ? 85 : zoom >= 140 ? 88 : zoom >= 130 ? 91 : zoom >= 120 ? 94 : zoom >= 110 ? 97 : zoom >= 100 ? 100 : 100;
        settings.setTextZoom(zoomFix);
    }
}
