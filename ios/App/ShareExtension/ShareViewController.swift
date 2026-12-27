import TroveKit
import UIKit
import UniformTypeIdentifiers

/// "Trove" in the share sheet. It saves the link to a file and closes. It never
/// signs in or uses the network, so it works offline and stays well inside the
/// small memory limit iOS gives extensions.
@objc(ShareViewController)
final class ShareViewController: UIViewController {
    private let message = UILabel()
    private let undo = UIButton(configuration: .bordered())
    private let done = UIButton(configuration: .borderedProminent())
    private var saved: Capture?
    private var closing: Task<Void, Never>?

    override func viewDidLoad() {
        super.viewDidLoad()
        layout()
        Task { await save() }
    }

    private func save() async {
        let received = await readItems()
        let text = received.map(\.value).joined(separator: "\n")
        // Prefer a real URL item; some apps put the link inside a text message.
        let link = received.filter(\.isURL).lazy.compactMap { LinkExtractor.firstLink(in: $0.value) }.first
            ?? LinkExtractor.firstLink(in: text)
        guard let link else {
            message.text = "Trove could not find a link to save."
            done.isHidden = false
            return showDebug(received)
        }
        do {
            guard let store = CaptureStore.shared() else { throw CocoaError(.fileNoSuchFile) }
            let capture = Capture(
                sourceUrl: link,
                sharedText: received.filter { !$0.isURL }.map(\.value).joined(separator: "\n")
            )
            try store.add(capture)
            saved = capture
            message.text = "Saved to Trove.\nOpen the app to finish."
            undo.isHidden = false
            UIAccessibility.post(notification: .announcement, argument: message.text)
        } catch {
            message.text = "Trove could not save this link. Try again."
        }
        done.isHidden = false
        showDebug(received)
        #if !DEBUG
        // VoiceOver users need time to reach the buttons, so they close it themselves.
        if saved != nil, !UIAccessibility.isVoiceOverRunning {
            closing = Task { [weak self] in
                try? await Task.sleep(for: .seconds(2))
                if !Task.isCancelled { self?.close() }
            }
        }
        #endif
    }

    private struct Received {
        let type: String
        let value: String
        let isURL: Bool
    }

    private func readItems() async -> [Received] {
        var result: [Received] = []
        for case let item as NSExtensionItem in extensionContext?.inputItems ?? [] {
            for provider in item.attachments ?? [] {
                for type in [UTType.url, .plainText] where provider.hasItemConformingToTypeIdentifier(type.identifier) {
                    let value = try? await provider.loadItem(forTypeIdentifier: type.identifier)
                    if let url = value as? URL {
                        result.append(Received(type: type.identifier, value: url.absoluteString, isURL: true))
                    } else if let text = value as? String {
                        result.append(Received(type: type.identifier, value: text, isURL: false))
                    }
                }
            }
            if let text = item.attributedContentText?.string, !text.isEmpty {
                result.append(Received(type: "attributedContentText", value: text, isURL: false))
            }
        }
        return result
    }

    private func close() {
        closing?.cancel()
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func layout() {
        view.backgroundColor = .systemBackground
        message.text = "Saving…"
        message.numberOfLines = 0
        message.textAlignment = .center
        message.font = .preferredFont(forTextStyle: .headline)
        message.adjustsFontForContentSizeCategory = true
        undo.configuration?.title = "Undo"
        done.configuration?.title = "Done"
        undo.isHidden = true
        done.isHidden = true
        undo.addAction(UIAction { [weak self] _ in
            if let id = self?.saved?.id { try? CaptureStore.shared()?.remove(id) }
            self?.close()
        }, for: .touchUpInside)
        done.addAction(UIAction { [weak self] _ in self?.close() }, for: .touchUpInside)
        let buttons = UIStackView(arrangedSubviews: [undo, done])
        buttons.spacing = 12
        let stack = UIStackView(arrangedSubviews: [message, buttons])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 20
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
        ])
    }

    /// Debug builds show exactly what the other app sent, for gate H5.
    private func showDebug(_ received: [Received]) {
        #if DEBUG
        let types = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
            .flatMap { $0.attachments ?? [] }
            .flatMap(\.registeredTypeIdentifiers)
        message.font = .preferredFont(forTextStyle: .footnote)
        message.text = """
        \(message.text ?? "")

        Offered types: \(types.joined(separator: ", "))

        \(received.map { "\($0.type): \($0.value)" }.joined(separator: "\n\n"))
        """
        #endif
    }
}
