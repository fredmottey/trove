import Capacitor
import SwiftUI
import TroveKit

/// The bridge between the web UI and iOS. It only translates: the work is in
/// TroveKit, which has tests. The matching TypeScript is src/trove/native.ts.
@objc(TroveNativePlugin)
final class TroveNativePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "TroveNativePlugin"
    let jsName = "TroveNative"
    let pluginMethods: [CAPPluginMethod] = [
        "searchPlaces", "resolvePlaces", "showMap", "listCaptures", "ackCapture",
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    @objc func searchPlaces(_ call: CAPPluginCall) {
        let query = call.getString("query") ?? ""
        let near = call.getString("near")
        answer(call) { try await PlaceSearch.shared.search(query, near: near) }
    }

    @objc func resolvePlaces(_ call: CAPPluginCall) {
        let ids = call.getArray("providerPlaceIds", String.self) ?? []
        answer(call) { try await PlaceSearch.shared.resolve(ids) }
    }

    @objc func showMap(_ call: CAPPluginCall) {
        let places = (call.getArray("places", JSObject.self) ?? []).compactMap { row -> MapPlace? in
            guard let id = row["id"] as? String,
                  let ref = row["providerPlaceId"] as? String,
                  let title = row["title"] as? String
            else { return nil }
            return MapPlace(id: id, providerPlaceId: ref, title: title)
        }
        Task { @MainActor in
            guard let presenter = self.bridge?.viewController, presenter.presentedViewController == nil else {
                return call.reject("The map is already open", "failed")
            }
            let screen = MapScreen(places: places) { selected in
                presenter.dismiss(animated: true) {
                    call.resolve(["selectedId": selected ?? NSNull()])
                }
            }
            let host = UIHostingController(rootView: screen)
            // Full screen: a swipe-to-dismiss sheet would close without an answer.
            host.modalPresentationStyle = .fullScreen
            presenter.present(host, animated: true)
        }
    }

    @objc func listCaptures(_ call: CAPPluginCall) {
        guard let store = CaptureStore.shared() else {
            return call.reject("The App Group is not configured", "failed")
        }
        do {
            let format = Date.ISO8601FormatStyle(includingFractionalSeconds: true)
            let captures = try store.list().map { capture in
                [
                    "id": capture.id.uuidString.lowercased(),
                    "sourceUrl": capture.sourceUrl,
                    "sharedText": capture.sharedText,
                    "capturedAt": capture.capturedAt.formatted(format),
                ]
            }
            call.resolve(["captures": captures])
        } catch {
            call.reject("Could not read shared links", "failed", error)
        }
    }

    @objc func ackCapture(_ call: CAPPluginCall) {
        guard let id = UUID(uuidString: call.getString("id") ?? "") else {
            return call.reject("Invalid capture ID", "failed")
        }
        do {
            try CaptureStore.shared()?.remove(id)
            call.resolve()
        } catch {
            call.reject("Could not remove the shared link", "failed", error)
        }
    }

    private func answer(_ call: CAPPluginCall, _ work: @escaping @MainActor () async throws -> [PlaceCandidate]) {
        Task { @MainActor in
            do {
                let places = try await work().map { place -> [String: Any] in
                    [
                        "provider": "apple",
                        "providerPlaceId": place.providerPlaceId ?? NSNull(),
                        "name": place.name,
                        "address": place.address,
                        "city": place.city,
                        "region": place.region,
                    ]
                }
                call.resolve(["places": places])
            } catch {
                let reason = (error as? PlaceSearchError) ?? PlaceSearchError(error)
                call.reject("Restaurant search failed", reason.rawValue)
            }
        }
    }
}
