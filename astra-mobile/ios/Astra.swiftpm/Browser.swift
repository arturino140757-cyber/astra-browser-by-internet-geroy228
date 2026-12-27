import SwiftUI
import UIKit
import WebKit

/// Вкладка. Когда webView == nil, вкладка спит и не занимает память.
@MainActor
final class BrowserTab: NSObject, ObservableObject, Identifiable {
    let id = UUID()
    let isPrivate: Bool
    @Published var title = "Новая вкладка"
    @Published var url: URL?            // nil — стартовая страница
    @Published var progress = 1.0
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var webView: WKWebView?
    var lastUsed = Date()
    var savedState: Any?
    var watchers: [NSKeyValueObservation] = []

    init(isPrivate: Bool, url: URL? = nil) {
        self.isPrivate = isPrivate
        self.url = url
        super.init()
    }
}

@MainActor
final class Browser: NSObject, ObservableObject {
    @Published var tabs: [BrowserTab] = []
    @Published var current: BrowserTab
    @Published var colors: [Color]
    @Published var isDark = true
    @Published var message: String?

    private var state: [String: Any]
    private let store = UserDefaults.standard
    private let startURL: URL?
    // Одно временное хранилище на все приватные вкладки; стирается, когда закрыта последняя.
    private var privateData = WKWebsiteDataStore.nonPersistent()

    private static let defaultColors = ["#17120f", "#241c17", "#f4e9df", "#ff7a33", "#120e0b"]

    override init() {
        let saved = UserDefaults.standard.string(forKey: "state") ?? "{}"
        state = Browser.parse(saved) ?? [:]
        startURL = Browser.findStartPage()
        colors = Browser.defaultColors.map { Color(hex: $0) }
        current = BrowserTab(isPrivate: false)
        super.init()
        tabs = (store.stringArray(forKey: "tabs") ?? []).map { BrowserTab(isPrivate: false, url: URL(string: $0)) }
        for tab in tabs { tab.title = tab.url?.host ?? "Новая вкладка" }
        applyColors()
        if let last = tabs.last { current = last } else { tabs = [current] }
        select(current)
    }

    /// В Swift Playgrounds и в Xcode ресурсы лежат в разных местах, поэтому ищем в обоих.
    private static func findStartPage() -> URL? {
        if let url = Bundle.main.url(forResource: "start", withExtension: "html") { return url }
        let nested = Bundle.main.urls(forResourcesWithExtension: "bundle", subdirectory: nil) ?? []
        for item in nested {
            if let url = Bundle(url: item as URL)?.url(forResource: "start", withExtension: "html") { return url }
        }
        return nil
    }

    private static func parse(_ text: String) -> [String: Any]? {
        guard let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    // MARK: вкладки

    func newTab(isPrivate: Bool = false, panel: String = "") {
        let tab = BrowserTab(isPrivate: isPrivate)
        tabs.append(tab)
        select(tab, panel: panel)
    }

    func select(_ tab: BrowserTab, panel: String = "") {
        current = tab
        tab.lastUsed = Date()
        if tab.webView == nil {
            let view = makeWebView(for: tab, configuration: configuration(isPrivate: tab.isPrivate))
            if let url = tab.url {
                if let saved = tab.savedState { view.interactionState = saved } else { view.load(URLRequest(url: url)) }
            } else {
                loadStart(tab, panel: panel)
            }
        }
        sleepOld()
        saveTabs()
    }

    func close(_ tab: BrowserTab) {
        guard let index = tabs.firstIndex(where: { $0.id == tab.id }) else { return }
        tabs.remove(at: index)
        sleep(tab)
        if tab.isPrivate && !tabs.contains(where: { $0.isPrivate }) { privateData = .nonPersistent() }
        if tabs.isEmpty { tabs = [BrowserTab(isPrivate: false)] }
        if tab.id == current.id { select(tabs[max(0, index - 1)]) } else { saveTabs() }
    }

    private func sleep(_ tab: BrowserTab) {
        guard let view = tab.webView else { return }
        tab.savedState = tab.url == nil ? nil : view.interactionState
        tab.watchers = []
        view.stopLoading()
        view.navigationDelegate = nil
        view.uiDelegate = nil
        view.removeFromSuperview()
        tab.webView = nil
    }

    private func sleepOld() {
        let limit = (state["eco"] as? Bool ?? false) ? 2 : 6
        let awake = tabs.filter { $0.webView != nil && $0.id != current.id }.sorted { $0.lastUsed < $1.lastUsed }
        for tab in awake.prefix(max(0, awake.count + 1 - limit)) { sleep(tab) }
    }

    private func saveTabs() {
        // Приватные вкладки на диск не пишем.
        store.set(tabs.filter { !$0.isPrivate }.map { $0.url?.absoluteString ?? "" }, forKey: "tabs")
    }

    // MARK: страницы

    private func configuration(isPrivate: Bool) -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = isPrivate ? privateData : .default()
        config.allowsInlineMediaPlayback = true
        config.upgradeKnownHostsToHTTPS = true
        return config
    }

    private func makeWebView(for tab: BrowserTab, configuration: WKWebViewConfiguration) -> WKWebView {
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.allowsBackForwardNavigationGestures = true
        view.navigationDelegate = self
        view.uiDelegate = self
        view.isOpaque = false
        let update: (WKWebView) -> Void = { [weak self, weak tab] view in
            DispatchQueue.main.async { [weak self, weak tab] in self?.refresh(tab, from: view) }
        }
        tab.watchers = [
            view.observe(\.estimatedProgress) { view, _ in update(view) },
            view.observe(\.canGoBack) { view, _ in update(view) },
            view.observe(\.canGoForward) { view, _ in update(view) },
            view.observe(\.title) { view, _ in update(view) },
            view.observe(\.url) { view, _ in update(view) }
        ]
        tab.webView = view
        return view
    }

    private func refresh(_ tab: BrowserTab?, from view: WKWebView) {
        guard let tab = tab, tab.webView === view else { return }
        tab.progress = view.estimatedProgress
        tab.canGoBack = view.canGoBack
        tab.canGoForward = view.canGoForward
        guard let url = view.url else { return }
        let page = url.isFileURL ? nil : url
        if tab.url != page {
            tab.url = page
            saveTabs()
        }
        if page == nil { tab.title = "Новая вкладка" } else if let title = view.title, !title.isEmpty { tab.title = title }
    }

    private func loadStart(_ tab: BrowserTab, panel: String) {
        guard let page = startURL else {
            message = "Не найден файл start.html. Скачайте проект заново."
            return
        }
        var data = state
        data["priv"] = tab.isPrivate
        data["open"] = panel
        data["n"] = UUID().uuidString
        if tab.isPrivate { data["notes"] = "" }
        guard let json = try? JSONSerialization.data(withJSONObject: data),
              let text = String(data: json, encoding: .utf8)?.addingPercentEncoding(withAllowedCharacters: .alphanumerics),
              let url = URL(string: page.absoluteString + "#" + text) else { return }
        tab.url = nil
        tab.title = "Новая вкладка"
        tab.webView?.loadFileURL(url, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    func openStart(_ panel: String = "") {
        // На стартовой странице открываем раздел тут же, с сайта — в новой вкладке.
        if current.url == nil && current.webView != nil {
            let tab = current
            sleep(tab)
            select(tab, panel: panel)
        } else {
            newTab(isPrivate: current.isPrivate, panel: panel)
        }
    }

    func go(_ input: String) {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let address = "^[^\\s/@:]+(\\.[^\\s/@:]+)*\\.\\p{L}{2,}([:/?#]\\S*)?$"
        var url: URL?
        if text.range(of: "^https?://\\S+$", options: [.regularExpression, .caseInsensitive]) != nil {
            url = URL(string: text)
        } else if text.range(of: address, options: .regularExpression) != nil {
            url = URL(string: "https://" + text)
        }
        if url == nil {
            var search = URLComponents(string: "https://www.google.com/search")
            search?.queryItems = [URLQueryItem(name: "q", value: text)]
            url = search?.url
        }
        if let url = url { current.webView?.load(URLRequest(url: url)) }
    }

    // MARK: команды стартовой страницы

    private func command(_ url: URL, from tab: BrowserTab) {
        let parts = url.absoluteString.split(separator: "#", maxSplits: 1)
        guard parts.count == 2, let data = String(parts[1]).removingPercentEncoding else { return }
        if url.host == "go" {
            go(data)
        } else if url.host == "save", data.count < 200_000, var next = Browser.parse(data) {
            if tab.isPrivate { next["notes"] = state["notes"] ?? "" } // приватные заметки не сохраняем
            state = next
            if let json = try? JSONSerialization.data(withJSONObject: next) {
                store.set(String(data: json, encoding: .utf8), forKey: "state")
            }
            applyColors()
            sleepOld()
        }
    }

    private func applyColors() {
        let saved = state["c"] as? [String] ?? []
        let list = saved.count == 5 ? saved : Browser.defaultColors
        colors = list.map { Color(hex: $0) }
        isDark = Browser.brightness(list[1]) < 0.5
    }

    private static func brightness(_ hex: String) -> Double {
        let value = Int(hex.dropFirst(), radix: 16) ?? 0
        let red = Double((value >> 16) & 255), green = Double((value >> 8) & 255), blue = Double(value & 255)
        return (0.299 * red + 0.587 * green + 0.114 * blue) / 255
    }

    private func owner(of view: WKWebView) -> BrowserTab? {
        tabs.first { $0.webView === view }
    }

    private func present(_ controller: UIViewController) -> Bool {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard var top = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow })?.rootViewController else { return false }
        while let next = top.presentedViewController { top = next }
        top.present(controller, animated: true)
        return true
    }
}

extension Browser: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return .cancel }
        if scheme == "astra" {
            // Команды принимаем только от нашей страницы, не от сайтов.
            if let tab = owner(of: webView), webView.url?.isFileURL == true, action.sourceFrame.isMainFrame { command(url, from: tab) }
            return .cancel
        }
        if ["tel", "mailto", "sms", "facetime", "tg", "whatsapp", "viber", "itms-apps"].contains(scheme) {
            if action.navigationType == .linkActivated { _ = await UIApplication.shared.open(url) }
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        // Отмена загрузки и передача ссылки другому приложению — не ошибки.
        if code == NSURLErrorCancelled || code == 102 { return }
        if webView === current.webView { message = "Страница не открылась. " + error.localizedDescription }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // Системе не хватило памяти, и она закрыла страницу.
        guard let tab = owner(of: webView) else { return }
        if tab.url == nil {
            sleep(tab)
            if tab.id == current.id { select(tab) }
        } else {
            webView.reload()
        }
    }
}

extension Browser: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let tab = BrowserTab(isPrivate: owner(of: webView)?.isPrivate ?? false, url: action.request.url)
        let view = makeWebView(for: tab, configuration: configuration)
        tabs.append(tab)
        select(tab)
        return view
    }

    func webViewDidClose(_ webView: WKWebView) {
        if let tab = owner(of: webView) { close(tab) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        _ = await ask(frame, message, cancel: false, field: nil)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await ask(frame, message, cancel: true, field: nil) != nil
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        await ask(frame, prompt, cancel: true, field: defaultText ?? "")
    }

    /// Окно сайта. Возвращает nil, если нажата «Отмена».
    private func ask(_ frame: WKFrameInfo, _ text: String, cancel: Bool, field: String?) async -> String? {
        await withCheckedContinuation { (done: CheckedContinuation<String?, Never>) in
            let alert = UIAlertController(title: frame.request.url?.host, message: text, preferredStyle: .alert)
            if let field = field { alert.addTextField { $0.text = field } }
            if cancel { alert.addAction(UIAlertAction(title: "Отмена", style: .cancel) { _ in done.resume(returning: nil) }) }
            alert.addAction(UIAlertAction(title: "ОК", style: .default) { [weak alert] _ in done.resume(returning: alert?.textFields?.first?.text ?? "") })
            if !present(alert) { done.resume(returning: nil) }
        }
    }
}

extension Color {
    init(hex: String) {
        let value = Int(hex.dropFirst(), radix: 16) ?? 0
        self.init(red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255, blue: Double(value & 255) / 255)
    }
}
