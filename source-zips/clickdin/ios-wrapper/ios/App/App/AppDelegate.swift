import UIKit
import AVFoundation
import Capacitor
import FirebaseCore
import FirebaseMessaging
import GoogleSignIn
import UserNotifications
import WebKit

extension Notification.Name {
    static let clickinNativePushStateDidChange = Notification.Name("clickinNativePushStateDidChange")
    static let clickinNativeGoogleSignInDidComplete = Notification.Name("clickinNativeGoogleSignInDidComplete")
    static let clickinNativeOpenConversation = Notification.Name("clickinNativeOpenConversation")
}

private enum ClickinPushKeys {
    static let token = "clickin_ios_fcm_token"
    static let apnsToken = "clickin_ios_apns_token"
    static let apnsEnvironment = "clickin_ios_apns_environment"
    static let permission = "clickin_ios_notification_permission"
    static let handlerName = "clickinNative"
}

private enum ClickinGoogleKeys {
    static let idToken = "idToken"
    static let error = "error"
    static let storedIdToken = "clickin_ios_google_id_token"
    static let storedError = "clickin_ios_google_error"
    static let webClientID = "183235851520-0g5i1ttjbcc5gqjt3o1cutlh0tavkspt.apps.googleusercontent.com"
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate, MessagingDelegate {
    var window: UIWindow?
    static weak var shared: AppDelegate?
    static weak var activeBridgeViewController: ClickinBridgeViewController?
    private var pendingConversationId: String?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        AppDelegate.shared = self

        if FirebaseApp.app() == nil {
            FirebaseApp.configure()
        }

        if let clientID = FirebaseApp.app()?.options.clientID, !clientID.isEmpty {
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(
                clientID: clientID,
                serverClientID: ClickinGoogleKeys.webClientID
            )
            NSLog("ClickinIOSAuth: configured GoogleSignIn with server client ID")
        } else {
            NSLog("ClickinIOSAuth: Firebase client ID missing during app launch")
        }

        Messaging.messaging().isAutoInitEnabled = true
        Messaging.messaging().delegate = self
        UNUserNotificationCenter.current().delegate = self
        requestNotificationAuthorizationIfNeeded()
        refreshNotificationPermissionStatus()
        application.applicationIconBadgeNumber = 0

        if let remoteNotification = launchOptions?[.remoteNotification] as? [AnyHashable: Any] {
            handleRemoteNotificationPayload(remoteNotification)
        }

        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {}

    func applicationDidEnterBackground(_ application: UIApplication) {}

    func applicationWillEnterForeground(_ application: UIApplication) {
        NSLog("ClickinIOSAuth: applicationWillEnterForeground")
        refreshNotificationPermissionStatus()
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        NSLog("ClickinIOSAuth: applicationDidBecomeActive")
        application.applicationIconBadgeNumber = 0
        refreshNotificationPermissionStatus()
    }

    func applicationWillTerminate(_ application: UIApplication) {}

    func application(
        _ application: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        NSLog("ClickinIOSAuth: application openURL received \(url.absoluteString)")
        if GIDSignIn.sharedInstance.handle(url) {
            NSLog("ClickinIOSAuth: GoogleSignIn handled callback URL")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                AppDelegate.activeBridgeViewController?.flushPendingGoogleSignInResultToWeb()
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
                AppDelegate.activeBridgeViewController?.flushPendingGoogleSignInResultToWeb()
            }
            return true
        }

        if url.scheme == "clickdin" {
            AppDelegate.activeBridgeViewController?.handleDeepLink(url)
            return true
        }

        NSLog("ClickinIOSAuth: GoogleSignIn did not handle callback URL")
        return ApplicationDelegateProxy.shared.application(application, open: url, options: options)
    }

    func application(
        _ application: UIApplication,
        continue userActivity: NSUserActivity,
        restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
    ) -> Bool {
        guard
            userActivity.activityType == NSUserActivityTypeBrowsingWeb,
            let url = userActivity.webpageURL
        else {
            return false
        }

        NotificationCenter.default.post(name: .capacitorOpenUniversalLink, object: [
            "url": url,
        ])
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        #if DEBUG
        let apnsTokenType: MessagingAPNSTokenType = .sandbox
        let apnsEnvironment = "development"
        #else
        let apnsTokenType: MessagingAPNSTokenType = .prod
        let apnsEnvironment = "production"
        #endif

        let apnsToken = deviceToken.map { String(format: "%02x", $0) }.joined()
        storeApnsToken(apnsToken, environment: apnsEnvironment)
        Messaging.messaging().setAPNSToken(deviceToken, type: apnsTokenType)
        Messaging.messaging().apnsToken = deviceToken
        Messaging.messaging().token { token, error in
            if let error {
                NSLog("ClickinIOSPush: failed to fetch FCM token after APNs registration: \(error.localizedDescription)")
                return
            }

            if let token {
                NSLog("ClickinIOSPush: fetched FCM token after APNs registration \(token)")
                self.storeFcmToken(token)
            }
        }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("ClickinIOSPush: failed to register for remote notifications: \(error.localizedDescription)")
    }

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard let fcmToken, !fcmToken.isEmpty else {
            NSLog("ClickinIOSPush: received empty FCM token")
            return
        }

        NSLog("ClickinIOSPush: received FCM token \(fcmToken)")
        storeFcmToken(fcmToken)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        let userInfo = notification.request.content.userInfo
        Messaging.messaging().appDidReceiveMessage(userInfo)
        completionHandler([.banner, .badge, .sound, .list])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        Messaging.messaging().appDidReceiveMessage(userInfo)
        UIApplication.shared.applicationIconBadgeNumber = 0
        handleRemoteNotificationPayload(userInfo)
        completionHandler()
    }

    func application(
        _ application: UIApplication,
        didReceiveRemoteNotification userInfo: [AnyHashable: Any],
        fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) {
        NSLog("ClickinIOSPush: remote notification payload \(userInfo)")
        Messaging.messaging().appDidReceiveMessage(userInfo)
        handleRemoteNotificationPayload(userInfo)
        completionHandler(.newData)
    }

    func requestNotificationPermission() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, error in
            if let error {
                NSLog("ClickinIOSPush: notification authorization request failed: \(error.localizedDescription)")
            }

            DispatchQueue.main.async {
                if granted {
                    UIApplication.shared.registerForRemoteNotifications()
                }
                self.refreshNotificationPermissionStatus()
            }
        }
    }

    private func requestNotificationAuthorizationIfNeeded() {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                switch settings.authorizationStatus {
                case .authorized, .provisional, .ephemeral:
                    UIApplication.shared.registerForRemoteNotifications()
                    self.refreshNotificationPermissionStatus()
                case .notDetermined:
                    self.refreshNotificationPermissionStatus()
                case .denied:
                    self.refreshNotificationPermissionStatus()
                @unknown default:
                    self.refreshNotificationPermissionStatus()
                }
            }
        }
    }

    func showLocalNotification(senderName: String, body: String, conversationId: String?) {
        let content = UNMutableNotificationContent()
        content.title = "Message from \(senderName)"
        content.body = body
        content.sound = .default
        if let conversationId, !conversationId.isEmpty {
            content.userInfo["conversationId"] = conversationId
            content.threadIdentifier = conversationId
        }

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.1, repeats: false)
        let request = UNNotificationRequest(
            identifier: "clickin-local-\(UUID().uuidString)",
            content: content,
            trigger: trigger
        )

        UNUserNotificationCenter.current().add(request) { error in
            if let error {
                NSLog("ClickinIOSPush: failed to schedule local notification: \(error.localizedDescription)")
            }
        }
    }

    func signOutFromGoogle() {
        GIDSignIn.sharedInstance.signOut()
        clearStoredGoogleSignInResult()
        NSLog("ClickinIOSAuth: cleared native Google session on logout")
    }

    func signInWithGoogle(presentingViewController: UIViewController, forceAccountPicker: Bool = true) {
        DispatchQueue.main.async {
            self.clearStoredGoogleSignInResult()
            AppDelegate.activeBridgeViewController?.clearWebGoogleSignInState()

            guard let clientID = FirebaseApp.app()?.options.clientID, !clientID.isEmpty else {
                NSLog("ClickinIOSAuth: missing Google client ID")
                self.dispatchGoogleSignInResult(idToken: nil, error: "Google Sign-In client ID is missing.")
                return
            }

            GIDSignIn.sharedInstance.configuration = GIDConfiguration(
                clientID: clientID,
                serverClientID: ClickinGoogleKeys.webClientID
            )

            if forceAccountPicker {
                GIDSignIn.sharedInstance.signOut()
                NSLog("ClickinIOSAuth: cleared cached Google account to show account picker")
            }

            NSLog("ClickinIOSAuth: starting native Google sign-in")
            GIDSignIn.sharedInstance.signIn(withPresenting: presentingViewController) { result, error in
                DispatchQueue.main.async {
                    if let error = error as NSError? {
                        if error.domain == GIDSignInError.errorDomain,
                           error.code == GIDSignInError.canceled.rawValue {
                            NSLog("ClickinIOSAuth: native Google sign-in cancelled by user")
                            self.dispatchGoogleSignInResult(idToken: nil, error: "Google sign-in was cancelled.")
                            return
                        }

                        NSLog("ClickinIOSAuth: native Google sign-in failed \(error.localizedDescription)")
                        self.dispatchGoogleSignInResult(idToken: nil, error: error.localizedDescription)
                        return
                    }

                    guard let user = result?.user else {
                        NSLog("ClickinIOSAuth: native Google sign-in completed without user")
                        self.dispatchGoogleSignInResult(
                            idToken: nil,
                            error: "Google sign-in did not return an account."
                        )
                        return
                    }

                    self.completeGoogleSignIn(with: user)
                }
            }
        }
    }

    private func completeGoogleSignIn(with user: GIDGoogleUser) {
        if let idToken = user.idToken?.tokenString, !idToken.isEmpty {
            NSLog("ClickinIOSAuth: native Google sign-in completed with immediate ID token")
            dispatchGoogleSignInResult(idToken: idToken, error: nil)
            return
        }

        user.refreshTokensIfNeeded { refreshedUser, refreshError in
            DispatchQueue.main.async {
                if let refreshError {
                    NSLog("ClickinIOSAuth: failed to refresh Google tokens \(refreshError.localizedDescription)")
                    self.dispatchGoogleSignInResult(idToken: nil, error: refreshError.localizedDescription)
                    return
                }

                let resolvedUser = refreshedUser ?? user
                let idToken = resolvedUser.idToken?.tokenString
                guard let idToken, !idToken.isEmpty else {
                    NSLog("ClickinIOSAuth: native Google sign-in completed without ID token")
                    self.dispatchGoogleSignInResult(
                        idToken: nil,
                        error: "Google sign-in did not return an ID token. Check the Firebase web client ID configuration."
                    )
                    return
                }

                NSLog("ClickinIOSAuth: native Google sign-in completed with refreshed ID token")
                self.dispatchGoogleSignInResult(idToken: idToken, error: nil)
            }
        }
    }

    func storedToken() -> String? {
        return UserDefaults.standard.string(forKey: ClickinPushKeys.token)
    }

    func storedApnsToken() -> String? {
        return UserDefaults.standard.string(forKey: ClickinPushKeys.apnsToken)
    }

    func storedApnsEnvironment() -> String? {
        return UserDefaults.standard.string(forKey: ClickinPushKeys.apnsEnvironment)
    }

    func storedPermission() -> String {
        return UserDefaults.standard.string(forKey: ClickinPushKeys.permission) ?? "default"
    }

    func refreshNotificationPermissionStatus() {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let permission = Self.permissionString(from: settings.authorizationStatus)
            UserDefaults.standard.set(permission, forKey: ClickinPushKeys.permission)
            if permission == "granted" {
                DispatchQueue.main.async {
                    UIApplication.shared.registerForRemoteNotifications()
                }
            }
            self.dispatchPushState(permission: permission, token: self.storedToken())
        }
    }

    func dispatchPushState(permission: String? = nil, token: String? = nil) {
        let userInfo: [String: Any] = [
            "permission": permission ?? storedPermission(),
            "token": token ?? storedToken() ?? "",
            "apnsToken": storedApnsToken() ?? "",
            "apnsEnvironment": storedApnsEnvironment() ?? "",
            "platform": "ios",
        ]

        DispatchQueue.main.async {
            NotificationCenter.default.post(
                name: .clickinNativePushStateDidChange,
                object: nil,
                userInfo: userInfo
            )
        }
    }

    private func storeFcmToken(_ token: String) {
        UserDefaults.standard.set(token, forKey: ClickinPushKeys.token)
        dispatchPushState(permission: storedPermission(), token: token)
    }

    private func storeApnsToken(_ token: String, environment: String) {
        UserDefaults.standard.set(token, forKey: ClickinPushKeys.apnsToken)
        UserDefaults.standard.set(environment, forKey: ClickinPushKeys.apnsEnvironment)
        dispatchPushState(permission: storedPermission(), token: storedToken())
    }

    private func handleRemoteNotificationPayload(_ userInfo: [AnyHashable: Any]) {
        let conversationId =
            userInfo["conversationId"] as? String
            ?? (userInfo["gcm.notification.conversationId"] as? String)
            ?? ((userInfo["data"] as? [String: Any])?["conversationId"] as? String)

        if let conversationId, !conversationId.isEmpty {
            pendingConversationId = conversationId
            dispatchPendingConversationIfPossible()
        }
    }

    func consumePendingConversationId() -> String? {
        let conversationId = pendingConversationId
        pendingConversationId = nil
        return conversationId
    }

    func dispatchPendingConversationIfPossible() {
        guard let conversationId = pendingConversationId, !conversationId.isEmpty else {
            return
        }

        DispatchQueue.main.async {
            NotificationCenter.default.post(
                name: .clickinNativeOpenConversation,
                object: nil,
                userInfo: ["conversationId": conversationId]
            )
        }
    }

    private func dispatchGoogleSignInResult(idToken: String?, error: String?) {
        if let idToken, !idToken.isEmpty {
            UserDefaults.standard.set(idToken, forKey: ClickinGoogleKeys.storedIdToken)
        } else {
            UserDefaults.standard.removeObject(forKey: ClickinGoogleKeys.storedIdToken)
        }

        if let error, !error.isEmpty {
            UserDefaults.standard.set(error, forKey: ClickinGoogleKeys.storedError)
        } else {
            UserDefaults.standard.removeObject(forKey: ClickinGoogleKeys.storedError)
        }

        NSLog("ClickinIOSAuth: dispatching Google sign-in result to native observers; hasToken=\(!(idToken ?? "").isEmpty) hasError=\(!(error ?? "").isEmpty)")

        DispatchQueue.main.async {
            AppDelegate.activeBridgeViewController?.deliverGoogleSignInResultToWeb(
                idToken: idToken ?? "",
                error: error ?? ""
            )
        }
    }

    private static func permissionString(from status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "default"
        @unknown default:
            return "default"
        }
    }

    func storedGoogleSignInResult() -> (idToken: String, error: String)? {
        let idToken = UserDefaults.standard.string(forKey: ClickinGoogleKeys.storedIdToken) ?? ""
        let error = UserDefaults.standard.string(forKey: ClickinGoogleKeys.storedError) ?? ""
        guard !idToken.isEmpty || !error.isEmpty else {
            return nil
        }
        return (idToken, error)
    }

    func clearStoredGoogleSignInResult() {
        UserDefaults.standard.removeObject(forKey: ClickinGoogleKeys.storedIdToken)
        UserDefaults.standard.removeObject(forKey: ClickinGoogleKeys.storedError)
    }
}

class ClickinBridgeViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private let appURL = URL(string: "https://clickin-183235851520.asia-southeast1.run.app")!
    private let loadingIndicator = UIActivityIndicatorView(style: .large)
    private var clickinWebView: WKWebView!
    private var googleDispatchRetryCount = 0
    private var googleDispatchRetryToken = 0
    private var keyboardOverlap: CGFloat = 0
    private var lastAppliedViewportHeight: Int = -1
    private var lastAppliedKeyboardVisible = false
    private var webViewBottomConstraint: NSLayoutConstraint!
    private var rootScrollOffsetObservation: NSKeyValueObservation?

    override func loadView() {
        let controller = WKUserContentController()
        controller.add(self, name: ClickinPushKeys.handlerName)
        controller.addUserScript(
            WKUserScript(
                source: nativeBridgeBootstrapScript(),
                injectionTime: .atDocumentStart,
                forMainFrameOnly: false
            )
        )

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.allowsInlineMediaPlayback = true
        if #available(iOS 10.0, *) {
            configuration.mediaTypesRequiringUserActionForPlayback = []
        }

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.bounces = false
        webView.scrollView.keyboardDismissMode = .interactive
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.automaticallyAdjustsScrollIndicatorInsets = false
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        clickinWebView = webView

        let containerView = UIView(frame: .zero)
        containerView.backgroundColor = .systemBackground
        webView.translatesAutoresizingMaskIntoConstraints = false
        containerView.addSubview(webView)
        webViewBottomConstraint = webView.bottomAnchor.constraint(equalTo: containerView.bottomAnchor)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: containerView.topAnchor),
            webView.leadingAnchor.constraint(equalTo: containerView.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: containerView.trailingAnchor),
            webViewBottomConstraint,
        ])
        rootScrollOffsetObservation = webView.scrollView.observe(\.contentOffset, options: [.new]) { [weak self] scrollView, _ in
            guard scrollView.contentOffset != .zero else { return }
            DispatchQueue.main.async {
                self?.resetWebViewScrollPosition()
            }
        }
        view = containerView
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        AppDelegate.activeBridgeViewController = self
        title = "Clickin"
        installLoadingIndicator()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handlePushStateChanged(_:)),
            name: .clickinNativePushStateDidChange,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleOpenConversation(_:)),
            name: .clickinNativeOpenConversation,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleApplicationDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardFrameChange(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardFrameChange(_:)),
            name: UIResponder.keyboardDidShowNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleKeyboardDidHide(_:)),
            name: UIResponder.keyboardDidHideNotification,
            object: nil
        )
        loadApp()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if keyboardOverlap == 0 {
            applyNativeViewportMetrics()
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        AppDelegate.activeBridgeViewController = self
        ensureBridgeInjectedIntoCurrentDocument()
        AppDelegate.shared?.refreshNotificationPermissionStatus()
        AppDelegate.shared?.dispatchPushState()
        AppDelegate.shared?.dispatchPendingConversationIfPossible()
        flushPendingGoogleSignInResultToWeb()
    }

    deinit {
        if AppDelegate.activeBridgeViewController === self {
            AppDelegate.activeBridgeViewController = nil
        }
        NotificationCenter.default.removeObserver(self)
        clickinWebView?.configuration.userContentController.removeScriptMessageHandler(forName: ClickinPushKeys.handlerName)
    }

    private func installLoadingIndicator() {
        loadingIndicator.translatesAutoresizingMaskIntoConstraints = false
        loadingIndicator.hidesWhenStopped = true
        loadingIndicator.color = .systemBlue
        view.addSubview(loadingIndicator)

        NSLayoutConstraint.activate([
            loadingIndicator.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            loadingIndicator.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
    }

    private func loadApp() {
        loadingIndicator.startAnimating()
        let request = URLRequest(
            url: appURL,
            cachePolicy: .reloadIgnoringLocalAndRemoteCacheData,
            timeoutInterval: 30
        )
        clickinWebView.load(request)
    }

    private func ensureBridgeInjectedIntoCurrentDocument() {
        let source = nativeBridgeBootstrapScript()
        clickinWebView?.evaluateJavaScript(source) { _, error in
            if let error {
                NSLog("ClickinIOSBridge: failed to inject current-document bridge: \(error.localizedDescription)")
            } else {
                NSLog("ClickinIOSBridge: native bridge injected into current document")
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == ClickinPushKeys.handlerName else {
            return
        }

        guard let payload = message.body as? [String: Any],
              let type = payload["type"] as? String else {
            return
        }

        switch type {
        case "requestNotificationPermission":
            AppDelegate.shared?.requestNotificationPermission()
        case "openExternalBrowser":
            guard let urlString = payload["url"] as? String, let url = URL(string: urlString) else {
                return
            }
            DispatchQueue.main.async {
                UIApplication.shared.open(url, options: [:]) { accepted in
                    NSLog("ClickinIOSPayments: opened external browser accepted=\(accepted) url=\(url.absoluteString)")
                }
            }
        case "pollGoogleSignInResult":
            flushPendingGoogleSignInResultToWeb()
        case "ackGoogleSignInResult":
            AppDelegate.shared?.clearStoredGoogleSignInResult()
        case "signOutFromGoogle":
            AppDelegate.shared?.signOutFromGoogle()
        case "signInWithGoogle":
            let forceAccountPicker = payload["forceAccountPicker"] as? Bool ?? true
            DispatchQueue.main.async {
                AppDelegate.shared?.signInWithGoogle(
                    presentingViewController: self,
                    forceAccountPicker: forceAccountPicker
                )
            }
        case "showLocalNotification":
            let senderName = payload["senderName"] as? String ?? "New message"
            let body = payload["body"] as? String ?? "You have a new message on Clickin."
            let conversationId = payload["conversationId"] as? String
            AppDelegate.shared?.showLocalNotification(
                senderName: senderName,
                body: body,
                conversationId: conversationId
            )
        default:
            break
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        resetWebViewScrollPosition()
        loadingIndicator.startAnimating()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        let absolute = url.absoluteString.lowercased()
        let isStripeCheckout =
            absolute.contains("checkout.stripe.com") ||
            absolute.contains("billing.stripe.com") ||
            absolute.contains("pay.stripe.com")

        if isStripeCheckout {
            DispatchQueue.main.async {
                UIApplication.shared.open(url, options: [:]) { accepted in
                    NSLog("ClickinIOSPayments: routed Stripe checkout to Safari accepted=\(accepted)")
                }
            }
            decisionHandler(.cancel)
            return
        }

        decisionHandler(.allow)
    }

    func handleDeepLink(_ url: URL) {
        guard url.scheme == "clickdin" else {
            return
        }

        var targetPath = "/"
        if url.host == "return" {
            if let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
               let target = components.queryItems?.first(where: { $0.name == "target" })?.value,
               !target.isEmpty {
                targetPath = target.hasPrefix("/") ? target : "/\(target)"
            }
        } else if let host = url.host, !host.isEmpty {
            targetPath = "/\(host)\(url.path)"
            if let query = url.query, !query.isEmpty {
                targetPath += "?\(query)"
            }
        } else if !url.path.isEmpty {
            targetPath = url.path
            if let query = url.query, !query.isEmpty {
                targetPath += "?\(query)"
            }
        }

        loadAppPath(targetPath)
    }

    private func loadAppPath(_ path: String) {
        let normalizedPath = path.hasPrefix("/") ? path : "/\(path)"
        let splitIndex = normalizedPath.firstIndex(of: "?")
        let pathOnly = splitIndex.map { String(normalizedPath[..<$0]) } ?? normalizedPath
        let queryOnly = splitIndex.map { String(normalizedPath[normalizedPath.index(after: $0)...]) }

        guard var components = URLComponents(url: appURL, resolvingAgainstBaseURL: false) else {
            return
        }
        components.path = pathOnly
        components.query = queryOnly

        guard let targetURL = components.url else {
            return
        }

        NSLog("ClickinIOSDeepLink: loading \(targetURL.absoluteString)")
        loadingIndicator.startAnimating()
        let request = URLRequest(
            url: targetURL,
            cachePolicy: .reloadIgnoringLocalAndRemoteCacheData,
            timeoutInterval: 30
        )
        clickinWebView?.load(request)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loadingIndicator.stopAnimating()
        resetWebViewScrollPosition()
        ensureBridgeInjectedIntoCurrentDocument()
        applyNativeViewportMetrics(retryAfter: 0.1)
        AppDelegate.shared?.dispatchPushState()
        AppDelegate.shared?.dispatchPendingConversationIfPossible()
        flushPendingGoogleSignInResultToWeb()
        let diagnosticsScript = """
        JSON.stringify({
          href: window.location.href,
          hasClickinIOS: !!window.ClickinIOS,
          hasNativeHandler: !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.clickinNative),
          hasGoogleSignIn: !!(window.ClickinIOS && window.ClickinIOS.signInWithGoogle)
        })
        """
        webView.evaluateJavaScript(diagnosticsScript) { result, _ in
            if let diagnostics = result as? String {
                NSLog("ClickinIOSWebView: diagnostics \(diagnostics)")
            }
        }
    }

    func webView(
        _ webView: WKWebView,
        didFail navigation: WKNavigation!,
        withError error: Error
    ) {
        loadingIndicator.stopAnimating()
        NSLog("ClickinIOSWebView: navigation failed: \(error.localizedDescription)")
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        loadingIndicator.stopAnimating()
        NSLog("ClickinIOSWebView: provisional navigation failed: \(error.localizedDescription)")
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            webView.load(navigationAction.request)
        }
        return nil
    }

    @available(iOS 15.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        requestMediaPermission(for: type) { granted in
            decisionHandler(granted ? .grant : .deny)
        }
    }

    @objc
    private func handlePushStateChanged(_ notification: Notification) {
        let permission = notification.userInfo?["permission"] as? String ?? "default"
        let token = notification.userInfo?["token"] as? String ?? ""
        dispatchPushStateToWeb(permission: permission, token: token)
    }

    @objc
    private func handleOpenConversation(_ notification: Notification) {
        let conversationId = notification.userInfo?["conversationId"] as? String ?? ""
        guard !conversationId.isEmpty else {
            return
        }

        dispatchPendingConversationToWeb(conversationId: conversationId)
    }

    @objc
    private func handleApplicationDidBecomeActive() {
        ensureBridgeInjectedIntoCurrentDocument()
        keyboardOverlap = 0
        webViewBottomConstraint.constant = 0
        view.layoutIfNeeded()
        resetWebViewScrollPosition()
        applyNativeViewportMetrics(retryAfter: 0.1)
        AppDelegate.shared?.dispatchPushState()
        AppDelegate.shared?.dispatchPendingConversationIfPossible()
        flushPendingGoogleSignInResultToWeb()
        clickinWebView?.evaluateJavaScript(
            """
            (function() {
              if (window.sessionStorage.getItem('clickin_external_checkout_pending') === '1') {
                window.location.href = '/payments/success?return=app';
              }
            })();
            """,
            completionHandler: nil
        )
    }

    @objc
    private func handleKeyboardFrameChange(_ notification: Notification) {
        guard let endFrameValue = notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue else {
            return
        }

        let keyboardFrame = view.convert(endFrameValue.cgRectValue, from: nil)
        keyboardOverlap = max(0, view.bounds.maxY - keyboardFrame.minY)
        let duration = notification.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        let animationCurveRaw = notification.userInfo?[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt ?? 7
        let animationOptions = UIView.AnimationOptions(rawValue: animationCurveRaw << 16)

        webViewBottomConstraint.constant = -keyboardOverlap
        resetWebViewScrollPosition()
        UIView.animate(
            withDuration: duration,
            delay: 0,
            options: [.beginFromCurrentState, animationOptions],
            animations: { [weak self] in
                self?.view.layoutIfNeeded()
            },
            completion: { [weak self] _ in
                self?.resetWebViewScrollPosition()
            }
        )
        applyNativeViewportMetrics(retryAfter: duration + 0.05)
    }

    @objc
    private func handleKeyboardDidHide(_ notification: Notification) {
        keyboardOverlap = 0
        webViewBottomConstraint.constant = 0
        view.layoutIfNeeded()
        resetWebViewScrollPosition()
        applyNativeViewportMetrics(retryAfter: 0.05)
    }

    private func resetWebViewScrollPosition() {
        guard clickinWebView != nil else { return }
        clickinWebView.scrollView.contentInset = .zero
        clickinWebView.scrollView.scrollIndicatorInsets = .zero
        if clickinWebView.scrollView.contentOffset != .zero {
            clickinWebView.scrollView.setContentOffset(.zero, animated: false)
        }
    }

    private func applyNativeViewportMetrics(retryAfter delay: TimeInterval? = nil) {
        guard clickinWebView != nil, view.bounds.height > 0 else {
            return
        }

        let availableHeight = max(1, view.bounds.height - keyboardOverlap)
        let roundedHeight = Int(availableHeight.rounded())
        let keyboardVisible = keyboardOverlap > 0
        let shouldApplyNow = roundedHeight != lastAppliedViewportHeight || keyboardVisible != lastAppliedKeyboardVisible

        guard shouldApplyNow || delay != nil else {
            return
        }

        lastAppliedViewportHeight = roundedHeight
        lastAppliedKeyboardVisible = keyboardVisible
        let script = """
        if (window.__clickinApplyNativeViewport) {
          window.__clickinApplyNativeViewport(\(roundedHeight), \(keyboardVisible ? "true" : "false"));
        }
        """

        let apply = { [weak self] in
            guard let self else { return }
            self.resetWebViewScrollPosition()
            self.clickinWebView.evaluateJavaScript(script, completionHandler: nil)
        }

        DispatchQueue.main.async(execute: apply)
        if let delay {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: apply)
        }
    }

    func flushPendingGoogleSignInResultToWeb() {
        guard let result = AppDelegate.shared?.storedGoogleSignInResult() else {
            return
        }

        NSLog("ClickinIOSAuth: flushing stored Google sign-in result to web; hasToken=\(!result.idToken.isEmpty) hasError=\(!result.error.isEmpty)")
        dispatchGoogleSignInToWeb(idToken: result.idToken, error: result.error)
    }

    func clearWebGoogleSignInState() {
        let script = """
        (function() {
          window.__clickinNativeGoogleSignInInFlight = false;
          window.__clickinNativeGoogleResult = null;
          try { window.localStorage.removeItem('clickin_native_google_signin_result'); } catch (e) {}
          try { window.sessionStorage.removeItem('clickin_native_google_signin_result'); } catch (e) {}
        })();
        """
        clickinWebView?.evaluateJavaScript(script, completionHandler: nil)
    }

    private func nativeBridgeBootstrapScript() -> String {
        return """
        (function() {
          document.documentElement.classList.add('clickin-native-wrapper', 'clickin-ios-wrapper');
          var applyClickinViewport = function() {
            if (!document.head) return;
            var viewport = document.querySelector('meta[name="viewport"]');
            if (!viewport) {
              viewport = document.createElement('meta');
              viewport.name = 'viewport';
              document.head.appendChild(viewport);
            }
            viewport.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
          };
          applyClickinViewport();
          document.addEventListener('DOMContentLoaded', applyClickinViewport, { once: true });

          var installNativeTimestampGuard = function() {
            if (!document.documentElement) return;
            if (!document.getElementById('clickin-native-timestamp-guard')) {
              var style = document.createElement('style');
              style.id = 'clickin-native-timestamp-guard';
              style.textContent =
                'html.clickin-native-wrapper .chat-swipe-timestamp,' +
                'html.clickin-native-wrapper [class~="right-[-80px]"]{' +
                  'opacity:0!important;visibility:hidden!important;' +
                '}' +
                'html.clickin-native-wrapper .chat-swipe-timestamp{' +
                  'right:-108px!important;width:104px!important;justify-content:flex-end!important;padding-right:8px!important;text-align:right!important;' +
                '}' +
                'html.clickin-native-wrapper .chat-swipe-timestamp > :not(:first-child){display:none!important;}' +
                'html.clickin-native-wrapper.clickin-native-swipe-active .chat-swipe-timestamp,' +
                'html.clickin-native-wrapper.clickin-native-swipe-active [style*="translateX(-"]>[class~="right-[-80px]"]{' +
                  'opacity:.7!important;visibility:visible!important;' +
                '}';
              (document.head || document.documentElement).appendChild(style);
            }

            if (!window.__clickinNativeTimestampSwipeBound) {
              window.__clickinNativeTimestampSwipeBound = true;
              var startX = null;
              var startY = null;
              var clearSwipe = function() {
                startX = null;
                startY = null;
                document.documentElement.classList.remove('clickin-native-swipe-active');
              };
              document.addEventListener('touchstart', function(event) {
                var touch = event.touches && event.touches[0];
                if (!touch) return;
                startX = touch.clientX;
                startY = touch.clientY;
                document.documentElement.classList.remove('clickin-native-swipe-active');
              }, { passive: true, capture: true });
              document.addEventListener('touchmove', function(event) {
                if (startX === null || startY === null) return;
                var touch = event.touches && event.touches[0];
                if (!touch) return;
                var diffX = touch.clientX - startX;
                var diffY = touch.clientY - startY;
                document.documentElement.classList.toggle(
                  'clickin-native-swipe-active',
                  diffX < -8 && Math.abs(diffX) > Math.abs(diffY)
                );
              }, { passive: true, capture: true });
              document.addEventListener('touchend', clearSwipe, true);
              document.addEventListener('touchcancel', clearSwipe, true);
              window.addEventListener('blur', clearSwipe);
              document.addEventListener('visibilitychange', function() {
                if (document.visibilityState !== 'visible') clearSwipe();
              });
            }
          };
          installNativeTimestampGuard();
          document.addEventListener('DOMContentLoaded', installNativeTimestampGuard, { once: true });

          if (!window.__clickinApplyHomepageRename) {
            window.__clickinApplyHomepageRename = function() {
              var p = (location.pathname || '').toLowerCase();
              var isHomepage = p === '/' || p === '/welcome' || p === '/home';
              document.querySelectorAll('h1').forEach(function(el) {
                var t = (el.textContent || '').replace(/\\s+/g, '').toLowerCase();
                if (isHomepage && (t === 'clickdin' || t === 'clickin')) {
                  el.textContent = 'Cickdin';
                }
              });
            };
          }
          if (!window.__clickinRenameHomepageBound) {
            window.__clickinRenameHomepageBound = true;
            new MutationObserver(function() {
              window.__clickinApplyHomepageRename();
            }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
            window.addEventListener('popstate', window.__clickinApplyHomepageRename);
            window.addEventListener('hashchange', window.__clickinApplyHomepageRename);
          }
          window.__clickinApplyHomepageRename();

          if (!window.__clickinApplyNativeViewport) {
            window.__clickinApplyNativeViewport = function(height, keyboardVisible) {
              if (!height || height < 1) return;
              document.documentElement.style.setProperty('--clickin-visual-viewport-height', Math.round(height) + 'px');
              if (keyboardVisible) {
                document.documentElement.style.setProperty('--clickin-composer-bottom-padding', '6px');
              } else {
                document.documentElement.style.removeProperty('--clickin-composer-bottom-padding');
              }
              window.dispatchEvent(new CustomEvent('clickin-native-viewport-changed', {
                detail: {
                  height: Math.round(height),
                  keyboardVisible: !!keyboardVisible
                }
              }));
            };
          }

          window.__clickinNativePermission = window.__clickinNativePermission || 'default';
          window.__clickinNativeToken = window.__clickinNativeToken || '';
          window.__clickinPendingGoogleResolvers = window.__clickinPendingGoogleResolvers || [];

          window.__clickinDeliverNativeGoogleResult = function(detail) {
            if (!detail || typeof detail !== 'object') {
              return;
            }
            window.__clickinNativeGoogleResult = detail;
            try {
              window.localStorage.setItem('clickin_native_google_signin_result', JSON.stringify(detail));
            } catch (e) {}
            try {
              window.sessionStorage.setItem('clickin_native_google_signin_result', JSON.stringify(detail));
            } catch (e) {}
            window.dispatchEvent(new CustomEvent('clickin-native-google-signin', { detail: detail }));
            if (window.__clickinPendingGoogleResolvers.length) {
              var pending = window.__clickinPendingGoogleResolvers.splice(0);
              pending.forEach(function(entry) {
                try {
                  if (detail.error) {
                    entry.reject(new Error(detail.error));
                  } else if (detail.idToken) {
                    entry.resolve(detail);
                  } else {
                    entry.reject(new Error('Google sign-in did not return an ID token.'));
                  }
                } catch (e) {}
              });
            }
          };

          if (!window.__clickinNativeGoogleListenerBound) {
            window.__clickinNativeGoogleListenerBound = true;
            window.addEventListener('clickin-native-google-signin', function(event) {
              if (event && event.detail) {
                window.__clickinNativeGoogleResult = event.detail;
              }
            }, true);
          }

          if (!window.__clickinNativeBridge) {
            window.__clickinNativeBridge = {
              isNativeWrapper: function() { return true; },
              getNotificationPermissionStatus: function() { return window.__clickinNativePermission || 'default'; },
              getFcmToken: function() { return window.__clickinNativeToken || ''; },
              pollGoogleSignInResult: function() {
                try {
                  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.clickinNative) {
                    window.webkit.messageHandlers.clickinNative.postMessage({ type: 'pollGoogleSignInResult' });
                  }
                } catch (e) {}
              },
              openExternalBrowser: function(url) {
                try {
                  if (!url) return false;
                  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.clickinNative) {
                    window.webkit.messageHandlers.clickinNative.postMessage({ type: 'openExternalBrowser', url: url });
                    return true;
                  }
                } catch (e) {}
                return false;
              },
              signOutFromGoogle: function() {
                try {
                  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.clickinNative) {
                    window.webkit.messageHandlers.clickinNative.postMessage({ type: 'signOutFromGoogle' });
                  }
                } catch (e) {}
                window.__clickinNativeGoogleSignInInFlight = false;
                window.__clickinNativeGoogleResult = null;
                try {
                  window.localStorage.removeItem('clickin_native_google_signin_result');
                  window.sessionStorage.removeItem('clickin_native_google_signin_result');
                } catch (storageError) {}
              },
              signInWithGoogle: function(forceAccountPicker) {
                if (window.__clickinNativeGoogleSignInTimeout) {
                  clearTimeout(window.__clickinNativeGoogleSignInTimeout);
                }
                window.__clickinNativeGoogleSignInInFlight = true;
                window.__clickinNativeGoogleResult = null;
                try {
                  window.localStorage.removeItem('clickin_native_google_signin_result');
                  window.sessionStorage.removeItem('clickin_native_google_signin_result');
                } catch (storageError) {}
                window.__clickinNativeGoogleSignInTimeout = setTimeout(function() {
                  window.__clickinNativeGoogleSignInInFlight = false;
                }, 90000);
                try {
                  if (!window.webkit || !window.webkit.messageHandlers || !window.webkit.messageHandlers.clickinNative) {
                    throw new Error('Native bridge unavailable.');
                  }
                  window.webkit.messageHandlers.clickinNative.postMessage({
                    type: 'signInWithGoogle',
                    forceAccountPicker: forceAccountPicker !== false
                  });
                } catch (e) {
                  window.__clickinNativeGoogleSignInInFlight = false;
                  var detail = { idToken: null, error: (e && e.message) ? e.message : 'Native bridge unavailable.' };
                  window.__clickinDeliverNativeGoogleResult(detail);
                }
              },
              signInWithNativeGoogle: function(forceAccountPicker) {
                window.__clickinNativeGoogleResult = null;
                try {
                  window.localStorage.removeItem('clickin_native_google_signin_result');
                  window.sessionStorage.removeItem('clickin_native_google_signin_result');
                } catch (e) {}

                return new Promise(function(resolve, reject) {
                  var settled = false;
                  var timeout = setTimeout(function() {
                    if (settled) return;
                    settled = true;
                    reject(new Error('Google sign-in timed out. Please try again.'));
                  }, 90000);

                  window.__clickinPendingGoogleResolvers.push({
                    resolve: function(value) {
                      if (settled) return;
                      settled = true;
                      clearTimeout(timeout);
                      resolve(value);
                    },
                    reject: function(error) {
                      if (settled) return;
                      settled = true;
                      clearTimeout(timeout);
                      reject(error);
                    }
                  });

                  window.__clickinNativeBridge.signInWithGoogle(forceAccountPicker);

                  var poll = setInterval(function() {
                    if (settled) {
                      clearInterval(poll);
                      return;
                    }
                    window.__clickinNativeBridge.pollGoogleSignInResult();
                    var pending = window.__clickinNativeGoogleResult;
                    if (!pending) {
                      try {
                        var storedPending = window.localStorage.getItem('clickin_native_google_signin_result') || window.sessionStorage.getItem('clickin_native_google_signin_result');
                        if (storedPending) {
                          pending = JSON.parse(storedPending);
                          window.__clickinNativeGoogleResult = pending;
                        }
                      } catch (e) {}
                    }
                    if (pending && (pending.idToken || pending.error)) {
                      clearInterval(poll);
                      if (settled) return;
                      settled = true;
                      clearTimeout(timeout);
                      if (pending.error) {
                        reject(new Error(pending.error));
                      } else if (pending.idToken) {
                        resolve(pending);
                      } else {
                        reject(new Error('Google sign-in did not return an ID token.'));
                      }
                    }
                  }, 200);
                });
              },
              requestNotificationPermission: function() {
                window.webkit.messageHandlers.clickinNative.postMessage({ type: 'requestNotificationPermission' });
              },
              showLocalNotification: function(senderName, body, conversationId) {
                window.webkit.messageHandlers.clickinNative.postMessage({
                  type: 'showLocalNotification',
                  senderName: senderName || '',
                  body: body || '',
                  conversationId: conversationId || null
                });
              }
            };
          }

          window.ClickinIOS = window.__clickinNativeBridge;

          try {
            var pendingGoogleResult = window.__clickinNativeGoogleResult;
            if (!pendingGoogleResult) {
              var storedGoogleResult = window.localStorage.getItem('clickin_native_google_signin_result') || window.sessionStorage.getItem('clickin_native_google_signin_result');
              if (storedGoogleResult) {
                pendingGoogleResult = JSON.parse(storedGoogleResult);
                window.__clickinNativeGoogleResult = pendingGoogleResult;
              }
            }

            if (pendingGoogleResult && (pendingGoogleResult.idToken || pendingGoogleResult.error)) {
              window.__clickinDeliverNativeGoogleResult(pendingGoogleResult);
            }
          } catch (e) {}
        })();
        """
    }

    private func dispatchPushStateToWeb(permission: String, token: String) {
        guard let webView = clickinWebView else {
            return
        }

        let payload: [String: Any] = [
            "isNativeWrapper": true,
            "platform": "ios",
            "permission": permission,
            "token": token,
            "apnsToken": AppDelegate.shared?.storedApnsToken() ?? "",
            "apnsEnvironment": AppDelegate.shared?.storedApnsEnvironment() ?? "",
        ]

        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: data, encoding: .utf8) else {
            return
        }

        let script = """
        (function() {
          var state = \(json);
          window.__clickinNativePermission = state.permission;
          window.__clickinNativeToken = state.token || '';
          window.__clickinNativeApnsToken = state.apnsToken || '';
          window.__clickinNativeApnsEnvironment = state.apnsEnvironment || '';
          window.dispatchEvent(new CustomEvent('clickin-native-push-state', { detail: state }));
        })();
        """

        DispatchQueue.main.async {
            webView.evaluateJavaScript(script) { _, _ in }
        }
    }

    func deliverGoogleSignInResultToWeb(idToken: String, error: String) {
        dispatchGoogleSignInToWeb(idToken: idToken, error: error)
    }

    private func dispatchGoogleSignInToWeb(idToken: String, error: String) {
        guard let webView = clickinWebView else {
            NSLog("ClickinIOSAuth: web view unavailable while dispatching Google sign-in result")
            return
        }

        let payload: [String: Any] = [
            ClickinGoogleKeys.idToken: idToken,
            ClickinGoogleKeys.error: error,
        ]

        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: data, encoding: .utf8) else {
            return
        }

        let script = """
        (function() {
          var detail = \(json);
          window.__clickinNativeGoogleSignInInFlight = false;
          window.__clickinNativeGoogleResult = detail;
          try {
            window.localStorage.setItem('clickin_native_google_signin_result', JSON.stringify(detail));
          } catch (e) {}
          try {
            window.sessionStorage.setItem('clickin_native_google_signin_result', JSON.stringify(detail));
          } catch (e) {}
          window.dispatchEvent(new CustomEvent('clickin-native-google-signin', { detail: detail }));
          if (window.__clickinPendingGoogleResolvers && window.__clickinPendingGoogleResolvers.length) {
            var pending = window.__clickinPendingGoogleResolvers.splice(0);
            pending.forEach(function(entry) {
              try {
                if (detail.error) {
                  entry.reject(new Error(detail.error));
                } else if (detail.idToken) {
                  entry.resolve(detail);
                } else {
                  entry.reject(new Error('Google sign-in did not return an ID token.'));
                }
              } catch (e) {}
            });
          }
          try {
            if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.clickinNative) {
              window.webkit.messageHandlers.clickinNative.postMessage({ type: 'ackGoogleSignInResult' });
            }
          } catch (e) {}
        })();
        """

        DispatchQueue.main.async {
            NSLog("ClickinIOSAuth: dispatching Google sign-in result into web view")
            webView.evaluateJavaScript(script) { _, evalError in
                if let evalError {
                    NSLog("ClickinIOSAuth: failed to dispatch Google sign-in result to web view: \(evalError.localizedDescription)")
                    self.retryDispatchGoogleSignInToWeb(idToken: idToken, error: error)
                    return
                }

                self.googleDispatchRetryCount = 0
                self.googleDispatchRetryToken += 1
                NSLog("ClickinIOSAuth: Google sign-in result dispatched to web view successfully")
            }
        }
    }

    private func retryDispatchGoogleSignInToWeb(idToken: String, error: String) {
        guard googleDispatchRetryCount < 24 else {
            NSLog("ClickinIOSAuth: giving up retrying Google sign-in dispatch after \(googleDispatchRetryCount) attempts")
            return
        }

        googleDispatchRetryCount += 1
        let attempt = googleDispatchRetryCount
        let retryToken = googleDispatchRetryToken
        let delay = DispatchTimeInterval.milliseconds(min(250 * attempt, 3000))
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            guard retryToken == self.googleDispatchRetryToken else {
                return
            }
            NSLog("ClickinIOSAuth: retrying Google sign-in dispatch attempt \(attempt)")
            self.ensureBridgeInjectedIntoCurrentDocument()
            self.dispatchGoogleSignInToWeb(idToken: idToken, error: error)
        }
    }

    private func dispatchPendingConversationToWeb(conversationId: String) {
        guard let webView = clickinWebView else {
            return
        }

        guard let data = try? JSONSerialization.data(withJSONObject: ["conversationId": conversationId], options: []),
              let json = String(data: data, encoding: .utf8) else {
            return
        }

        let script = """
        (function() {
          var payload = \(json);
          try {
            window.localStorage.setItem('clickin_pending_conversation', payload.conversationId);
          } catch (error) {
            console.warn('Failed to store pending conversation', error);
          }
          window.dispatchEvent(new CustomEvent('clickin-native-open-conversation', {
            detail: payload
          }));
        })();
        """

        DispatchQueue.main.async {
            webView.evaluateJavaScript(script) { _, evalError in
                if let evalError {
                    NSLog("ClickinIOSPush: failed to dispatch pending conversation to web: \(evalError.localizedDescription)")
                    return
                }

                _ = AppDelegate.shared?.consumePendingConversationId()
            }
        }
    }

    private func requestMediaPermission(for type: WKMediaCaptureType, completion: @escaping (Bool) -> Void) {
        switch type {
        case .camera:
            requestCaptureAccess(for: .video, completion: completion)
        case .microphone:
            requestCaptureAccess(for: .audio, completion: completion)
        case .cameraAndMicrophone:
            requestCaptureAccess(for: .video) { cameraGranted in
                guard cameraGranted else {
                    completion(false)
                    return
                }

                self.requestCaptureAccess(for: .audio, completion: completion)
            }
        @unknown default:
            completion(false)
        }
    }

    private func requestCaptureAccess(for mediaType: AVMediaType, completion: @escaping (Bool) -> Void) {
        switch AVCaptureDevice.authorizationStatus(for: mediaType) {
        case .authorized:
            completion(true)
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: mediaType) { granted in
                DispatchQueue.main.async {
                    completion(granted)
                }
            }
        case .denied, .restricted:
            completion(false)
        @unknown default:
            completion(false)
        }
    }
}
