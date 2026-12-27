import SwiftUI
import WebKit

struct WebPage: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

struct BrowserView: View {
    @StateObject private var browser = Browser()

    var body: some View {
        GeometryReader { area in
            HStack(spacing: 0) {
                if area.size.width >= 700 { Rail(browser: browser) }
                VStack(spacing: 0) {
                    AddressBar(browser: browser, tab: browser.current, compact: area.size.width < 700)
                    WebArea(tab: browser.current)
                }
            }
        }
        .background(browser.colors[1].ignoresSafeArea())
        .tint(browser.colors[3])
        .preferredColorScheme(browser.isDark ? .dark : .light)
        .alert("Астра", isPresented: Binding(get: { browser.message != nil }, set: { if !$0 { browser.message = nil } })) {
            Button("ОК") { browser.message = nil }
        } message: {
            Text(browser.message ?? "")
        }
    }
}

struct WebArea: View {
    @ObservedObject var tab: BrowserTab

    var body: some View {
        if let view = tab.webView {
            WebPage(webView: view).id(ObjectIdentifier(view)).ignoresSafeArea(.container, edges: .bottom)
        } else {
            Color.clear
        }
    }
}

struct Tool: Identifiable {
    let id: String
    let name: String
    let icon: String
    static let all = [
        Tool(id: "", name: "Главная", icon: "house"),
        Tool(id: "ai", name: "ИИ", icon: "sparkles"),
        Tool(id: "themes", name: "Темы", icon: "paintpalette"),
        Tool(id: "walls", name: "Обои", icon: "photo"),
        Tool(id: "notes", name: "Заметки", icon: "note.text"),
        Tool(id: "calc", name: "Счёт", icon: "function"),
        Tool(id: "settings", name: "Настройки", icon: "gearshape")
    ]
}

/// Полоска функций слева на iPad.
struct Rail: View {
    @ObservedObject var browser: Browser

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 4) {
                ForEach(Tool.all) { tool in
                    item(tool.name, tool.icon) { browser.openStart(tool.id) }
                }
                item("Приват", "eyeglasses") { browser.newTab(isPrivate: true) }
            }
            .padding(.vertical, 8)
        }
        .frame(width: 84)
        .foregroundColor(browser.colors[2])
        .background(browser.colors[1])
    }

    private func item(_ name: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 20))
                Text(name).font(.system(size: 12))
            }
            .frame(width: 76, height: 58)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

struct AddressBar: View {
    @ObservedObject var browser: Browser
    @ObservedObject var tab: BrowserTab
    let compact: Bool
    @State private var text = ""
    @FocusState private var editing: Bool

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 4) {
                icon("chevron.left", "Назад") { tab.webView?.goBack() }.disabled(!tab.canGoBack)
                if !compact { icon("chevron.right", "Вперёд") { tab.webView?.goForward() }.disabled(!tab.canGoForward) }
                HStack(spacing: 6) {
                    if tab.isPrivate { Image(systemName: "eyeglasses").accessibilityLabel("Приватная вкладка") }
                    TextField("Поиск или адрес", text: $text)
                        .focused($editing)
                        .keyboardType(.webSearch)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.go)
                        .onSubmit { browser.go(text) }
                }
                .padding(.horizontal, 12)
                .frame(height: 40)
                .background(browser.colors[4])
                .clipShape(RoundedRectangle(cornerRadius: 10))
                icon("arrow.clockwise", "Обновить") { tab.webView?.reload() }
                tabsMenu
                if compact { toolsMenu }
            }
            .padding(6)
            ProgressView(value: min(max(tab.progress, 0), 1)).opacity(tab.progress < 1 ? 1 : 0).frame(height: 2)
        }
        .foregroundColor(browser.colors[2])
        .background(browser.colors[1])
        .onAppear { showAddress() }
        .onChange(of: tab.id) { _ in editing = false; showAddress() }
        .onChange(of: tab.url) { _ in if !editing { showAddress() } }
        .onChange(of: editing) { _ in showAddress() }
    }

    private func showAddress() {
        text = (editing ? tab.url?.absoluteString : tab.url?.host) ?? ""
    }

    private var tabsMenu: some View {
        Menu {
            Button { browser.newTab() } label: { Label("Новая вкладка", systemImage: "plus") }
            Button { browser.newTab(isPrivate: true) } label: { Label("Приватная вкладка", systemImage: "eyeglasses") }
            Button(role: .destructive) { browser.close(tab) } label: { Label("Закрыть вкладку", systemImage: "xmark") }
            Divider()
            ForEach(browser.tabs) { item in
                Button { browser.select(item) } label: {
                    if item.id == tab.id { Label(item.title, systemImage: "checkmark") } else { Text(item.title) }
                }
            }
        } label: {
            Text("\(browser.tabs.count)")
                .font(.system(size: 15, weight: .semibold))
                .frame(width: 26, height: 26)
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(lineWidth: 2))
                .frame(width: 44, height: 44)
        }
        .accessibilityLabel("Вкладки: \(browser.tabs.count)")
    }

    private var toolsMenu: some View {
        Menu {
            Button { tab.webView?.goForward() } label: { Label("Вперёд", systemImage: "chevron.right") }.disabled(!tab.canGoForward)
            ForEach(Tool.all) { tool in
                Button { browser.openStart(tool.id) } label: { Label(tool.name, systemImage: tool.icon) }
            }
            if let url = tab.url { ShareLink("Поделиться", item: url) }
        } label: {
            Image(systemName: "ellipsis").frame(width: 40, height: 44)
        }
        .accessibilityLabel("Меню")
    }

    private func icon(_ name: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: name).font(.system(size: 18, weight: .medium)).frame(width: 40, height: 44).contentShape(Rectangle())
        }
        .accessibilityLabel(label)
    }
}
