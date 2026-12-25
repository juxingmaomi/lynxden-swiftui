import ObjectiveC.runtime
import WebKit

// The Capacitor Keyboard plugin uses inputAccessoryView to hide WebKit's form bar.
// Apply that behavior to this WebView's content view instead of changing the global class.
// Reference: ionic-team/capacitor-keyboard, d0260dab8803147e70524cbf81a350b0bc57f7cc.
@MainActor
enum WebFormKeyboard {
    private static let suffix = "_LynxDenWithoutFormBar"

    static func hideAccessoryBar(in webView: WKWebView) {
        guard let contentClass = NSClassFromString("WKContentView") else { return }
        visit(webView.scrollView, contentClass: contentClass)
    }

    private static func visit(_ view: UIView, contentClass: AnyClass) {
        if view.isKind(of: contentClass) {
            install(on: view)
            return
        }
        for child in view.subviews { visit(child, contentClass: contentClass) }
    }

    private static func install(on contentView: UIView) {
        guard let originalClass = object_getClass(contentView) else { return }
        let originalName = NSStringFromClass(originalClass)
        guard !originalName.hasSuffix(suffix) else { return }
        let name = originalName + suffix
        let replacement: AnyClass
        if let existing = NSClassFromString(name) {
            replacement = existing
        } else {
            let selector = #selector(getter: UIResponder.inputAccessoryView)
            guard let originalMethod = class_getInstanceMethod(originalClass, selector),
                  let encoding = method_getTypeEncoding(originalMethod),
                  let created = objc_allocateClassPair(originalClass, name, 0) else { return }
            let emptyAccessory: @convention(block) (AnyObject) -> AnyObject? = { _ in nil }
            let implementation = imp_implementationWithBlock(emptyAccessory)
            guard class_addMethod(created, selector, implementation, encoding) else {
                imp_removeBlock(implementation)
                objc_disposeClassPair(created)
                return
            }
            objc_registerClassPair(created)
            replacement = created
        }
        object_setClass(contentView, replacement)
        contentView.inputAssistantItem.leadingBarButtonGroups = []
        contentView.inputAssistantItem.trailingBarButtonGroups = []
        if contentView.isFirstResponder { contentView.reloadInputViews() }
    }
}

final class PreviewKeyboardWebView: WKWebView {
    override func layoutSubviews() {
        super.layoutSubviews()
        WebFormKeyboard.hideAccessoryBar(in: self)
    }
}
