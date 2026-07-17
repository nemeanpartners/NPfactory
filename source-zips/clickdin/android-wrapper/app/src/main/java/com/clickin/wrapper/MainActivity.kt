package com.clickin.wrapper

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.ConsoleMessage
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var loadingOverlay: LinearLayout
    private lateinit var loadingText: TextView
    private var pendingConversationId: String? = null

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            dispatchNativePushState()
        }

    private val googleSignInLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
            try {
                val account = task.getResult(ApiException::class.java)
                val idToken = account.idToken
                if (!idToken.isNullOrBlank()) {
                    dispatchNativeGoogleSignIn(idToken = idToken, error = null)
                } else {
                    dispatchNativeGoogleSignIn(idToken = null, error = "Google sign-in did not return an ID token.")
                }
            } catch (error: ApiException) {
                dispatchNativeGoogleSignIn(
                    idToken = null,
                    error = "Google sign-in failed with status code ${error.statusCode}.",
                )
            } catch (error: Exception) {
                dispatchNativeGoogleSignIn(
                    idToken = null,
                    error = error.message ?: "Google sign-in failed.",
                )
            }
        }

    companion object {
        const val extraConversationId = "conversation_id"
        private const val appUrl = "https://clickin-183235851520.asia-southeast1.run.app"
        private const val logTag = "ClickinWrapper"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        Log.d(logTag, "════════════════════════════════════════════════════════")
        Log.d(logTag, "🚀 MainActivity.onCreate() called")
        Log.d(logTag, "Package: $packageName")
        Log.d(logTag, "Version: Android ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})")
        
        NotificationHelper.createNotificationChannel(this)
        handleIntent(intent)

        webView = findViewById(R.id.webview)
        loadingOverlay = findViewById(R.id.loading_overlay)
        loadingText = findViewById(R.id.loading_text)
        showLoading("Loading Clickin...")
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowContentAccess = true
            allowFileAccess = true
            loadsImagesAutomatically = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = false
            textZoom = 100
            userAgentString = "$userAgentString ClickinAndroidWrapper/1.0"
        }
        webView.addJavascriptInterface(AndroidBridge(), "ClickinAndroid")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val allowedResources = request.resources.filter {
                    it == PermissionRequest.RESOURCE_AUDIO_CAPTURE ||
                        it == PermissionRequest.RESOURCE_VIDEO_CAPTURE
                }.toTypedArray()

                if (allowedResources.isNotEmpty()) {
                    request.grant(allowedResources)
                } else {
                    request.deny()
                }
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                Log.i(
                    logTag,
                    "JS ${consoleMessage.messageLevel()}: ${consoleMessage.message()} @${consoleMessage.sourceId()}:${consoleMessage.lineNumber()}",
                )
                return super.onConsoleMessage(consoleMessage)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                view.loadUrl(request.url.toString())
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                showLoading("Loading Clickin...")
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                Log.d(logTag, "✅ WebView page loaded: $url")
                view.evaluateJavascript(
                    "document.documentElement.classList.add('clickin-native-wrapper','clickin-android-wrapper');" +
                        "var viewport=document.querySelector('meta[name=\\\"viewport\\\"]');" +
                        "if(viewport){viewport.content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';}" +
                        "(function(){" +
                        "if(!document.getElementById('clickin-native-timestamp-guard')){" +
                        "var s=document.createElement('style');s.id='clickin-native-timestamp-guard';" +
                        "s.textContent='html.clickin-native-wrapper .chat-swipe-timestamp,html.clickin-native-wrapper [class~=\"right-[-80px]\"]{opacity:0!important;visibility:hidden!important}html.clickin-native-wrapper .chat-swipe-timestamp{right:-108px!important;width:104px!important;justify-content:flex-end!important;padding-right:8px!important;text-align:right!important}html.clickin-native-wrapper .chat-swipe-timestamp>:not(:first-child){display:none!important}html.clickin-native-wrapper.clickin-native-swipe-active .chat-swipe-timestamp,html.clickin-native-wrapper.clickin-native-swipe-active [style*=\"translateX(-\"]>[class~=\"right-[-80px]\"]{opacity:.7!important;visibility:visible!important}';" +
                        "(document.head||document.documentElement).appendChild(s);}" +
                        "if(!window.__clickinNativeTimestampSwipeBound){window.__clickinNativeTimestampSwipeBound=true;" +
                        "var sx=null,sy=null;var clear=function(){sx=null;sy=null;document.documentElement.classList.remove('clickin-native-swipe-active');};" +
                        "document.addEventListener('touchstart',function(e){var t=e.touches&&e.touches[0];if(!t)return;sx=t.clientX;sy=t.clientY;document.documentElement.classList.remove('clickin-native-swipe-active');},{passive:true,capture:true});" +
                        "document.addEventListener('touchmove',function(e){if(sx===null||sy===null)return;var t=e.touches&&e.touches[0];if(!t)return;var dx=t.clientX-sx,dy=t.clientY-sy;document.documentElement.classList.toggle('clickin-native-swipe-active',dx < -8&&Math.abs(dx)>Math.abs(dy));},{passive:true,capture:true});" +
                        "document.addEventListener('touchend',clear,true);document.addEventListener('touchcancel',clear,true);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',function(){if(document.visibilityState!=='visible')clear();});}" +
                        "})();" +
                        "(function(){" +
                        "if(window.__clickinRenameHomepageBound){window.__clickinApplyHomepageRename&&window.__clickinApplyHomepageRename();return;}" +
                        "window.__clickinApplyHomepageRename=function(){" +
                        "var p=(location.pathname||'').toLowerCase();" +
                        "var isHomepage=(p==='/'||p==='/welcome'||p==='/home');" +
                        "document.querySelectorAll('h1').forEach(function(el){" +
                        "var t=(el.textContent||'').replace(/\\s+/g,'').toLowerCase();" +
                        "if(isHomepage&&(t==='clickdin'||t==='clickin'||t==='clickdin')){el.textContent='Cickdin';}" +
                        "});" +
                        "};" +
                        "window.__clickinRenameHomepageBound=true;" +
                        "window.__clickinApplyHomepageRename();" +
                        "new MutationObserver(function(){window.__clickinApplyHomepageRename();}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});" +
                        "window.addEventListener('popstate',window.__clickinApplyHomepageRename);" +
                        "window.addEventListener('hashchange',window.__clickinApplyHomepageRename);" +
                        "})();",
                    null,
                )
                fetchCurrentFcmToken()
                dispatchNativePushState()
                dispatchPendingConversation()
                maybePromptForNotifications()
                hideLoading()
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError,
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    val message = error.description?.toString() ?: "Unknown page load failure"
                    Log.e(logTag, "WebView main-frame error: $message")
                    showLoading("Load failed: $message")
                }
            }
        }

        webView.loadUrl(appUrl)
        fetchCurrentFcmToken()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
        dispatchNativePushState()
        dispatchPendingConversation()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onResume() {
        super.onResume()
        dispatchNativePushState()
        dispatchPendingConversation()
    }

    private fun handleIntent(intent: Intent?) {
        pendingConversationId = intent?.getStringExtra(extraConversationId)
    }

    private fun fetchCurrentFcmToken() {
        Log.d(logTag, "📱 Requesting FCM token from Firebase...")
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { token ->
                Log.d(logTag, "✅ FCM token retrieved: $token")
                NotificationHelper.saveToken(this, token)
                Log.d(logTag, "✅ Token saved to SharedPreferences")
                dispatchNativePushState()
            }
            .addOnFailureListener { exception ->
                Log.e(logTag, "❌ Failed to get FCM token: ${exception.message}")
                exception.printStackTrace()
            }
            .addOnCompleteListener { task ->
                if (!task.isSuccessful) {
                    Log.w(logTag, "⚠️ FCM token task completed but not successful")
                }
            }
    }

    private fun requestNotificationPermissionFromUser() {
        NotificationHelper.markNotificationPromptShown(this)

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            dispatchNativePushState()
            return
        }

        val permissionStatus = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        )

        if (permissionStatus == PackageManager.PERMISSION_GRANTED) {
            dispatchNativePushState()
        } else {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun maybePromptForNotifications() {
        if (NotificationHelper.areNotificationsEnabled(this)) {
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!NotificationHelper.wasNotificationPromptShown(this)) {
                requestNotificationPermissionFromUser()
            }
        }
    }

    private fun showLoading(message: String) {
        loadingText.text = message
        loadingOverlay.visibility = View.VISIBLE
    }

    private fun hideLoading() {
        loadingOverlay.visibility = View.GONE
    }

    private fun launchNativeGoogleSignIn(forceAccountPicker: Boolean = true) {
        val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestIdToken(getString(R.string.default_web_client_id))
            .build()

        val client = GoogleSignIn.getClient(this, options)
        val launchSignIn = {
            googleSignInLauncher.launch(client.signInIntent)
        }

        if (forceAccountPicker) {
            client.signOut().addOnCompleteListener { launchSignIn() }
        } else {
            launchSignIn()
        }
    }

    private fun signOutFromGoogleAccount() {
        val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestIdToken(getString(R.string.default_web_client_id))
            .build()

        GoogleSignIn.getClient(this, options).signOut()
    }

    private fun dispatchNativePushState() {
        val currentUrl = webView.url ?: return
        if (!currentUrl.startsWith(appUrl)) {
            return
        }

        val payload = JSONObject().apply {
            put("isNativeWrapper", true)
            put("permission", getNotificationPermissionStatus())
            put("token", NotificationHelper.getStoredToken(this@MainActivity) ?: JSONObject.NULL)
        }

        webView.evaluateJavascript(
            """
            (() => {
              const nativePushStatePayload = $payload;
              window.dispatchEvent(new CustomEvent('clickin-native-push-state', {
                detail: nativePushStatePayload
              }));
            })();
            """.trimIndent(),
            null,
        )
    }

    private fun dispatchNativeGoogleSignIn(idToken: String?, error: String?) {
        val currentUrl = webView.url ?: return
        if (!currentUrl.startsWith(appUrl)) {
            return
        }

        val payload = JSONObject().apply {
            put("idToken", idToken ?: JSONObject.NULL)
            put("error", error ?: JSONObject.NULL)
        }

        webView.evaluateJavascript(
            """
            (() => {
              window.dispatchEvent(new CustomEvent('clickin-native-google-signin', {
                detail: $payload
              }));
            })();
            """.trimIndent(),
            null,
        )
    }

    private fun dispatchPendingConversation() {
        val conversationId = pendingConversationId ?: return
        val currentUrl = webView.url ?: return
        if (!currentUrl.startsWith(appUrl)) {
            return
        }
        val safeConversationId = JSONObject.quote(conversationId)

        webView.evaluateJavascript(
            """
            (() => {
              try {
                window.localStorage.setItem('clickin_pending_conversation', $safeConversationId);
              } catch (error) {
                console.warn('Failed to store pending conversation', error);
              }
              window.dispatchEvent(new CustomEvent('clickin-native-open-conversation', {
                detail: { conversationId: $safeConversationId }
              }));
            })();
            """.trimIndent(),
            null,
        )
        pendingConversationId = null
    }

    private fun getNotificationPermissionStatus(): String {
        val appNotificationsEnabled = NotificationHelper.areNotificationsEnabled(this)
        if (!appNotificationsEnabled) {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                "default"
            } else {
                "denied"
            }
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return "granted"
        }

        return if (
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            "granted"
        } else {
            "default"
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun isNativeWrapper(): Boolean = true

        @JavascriptInterface
        fun getNotificationPermissionStatus(): String = this@MainActivity.getNotificationPermissionStatus()

        @JavascriptInterface
        fun getFcmToken(): String = NotificationHelper.getStoredToken(this@MainActivity) ?: ""

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread {
                requestNotificationPermissionFromUser()
            }
        }

        @JavascriptInterface
        fun showLocalNotification(senderName: String, body: String, conversationId: String?) {
            runOnUiThread {
                NotificationHelper.showMessageNotification(
                    context = this@MainActivity,
                    senderName = senderName,
                    body = body,
                    conversationId = conversationId,
                )
            }
        }

        @JavascriptInterface
        fun openNotificationSettings() {
            runOnUiThread {
                val intent = Intent().apply {
                    action = Settings.ACTION_APP_NOTIFICATION_SETTINGS
                    putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                }
                startActivity(intent)
            }
        }

        @JavascriptInterface
        fun signInWithGoogle(forceAccountPicker: Boolean) {
            runOnUiThread {
                launchNativeGoogleSignIn(forceAccountPicker)
            }
        }

        @JavascriptInterface
        fun signOutFromGoogle() {
            runOnUiThread {
                signOutFromGoogleAccount()
            }
        }
    }
}
