import MapKit
import SwiftUI

public struct MapPlace: Identifiable, Equatable, Sendable {
    public let id: String
    public let providerPlaceId: String
    public let title: String

    public init(id: String, providerPlaceId: String, title: String) {
        self.id = id
        self.providerPlaceId = providerPlaceId
        self.title = title
    }
}

/// Shows saved places on Apple's map. Pins are looked up from Place IDs each time
/// and appear as they arrive, so a long list never blocks the screen.
public struct MapScreen: View {
    private struct Pin: Identifiable {
        let place: MapPlace
        let item: MKMapItem
        var id: String { place.id }
    }

    let places: [MapPlace]
    let close: (String?) -> Void
    @State private var pins: [Pin] = []
    @State private var missing = 0
    @State private var loading = true
    @State private var selected: String?

    public init(places: [MapPlace], close: @escaping (String?) -> Void) {
        self.places = places
        self.close = close
    }

    public var body: some View {
        NavigationStack {
            // The minimum distance keeps a single pin from opening at rooftop level.
            Map(initialPosition: .automatic, bounds: MapCameraBounds(minimumDistance: 600), selection: $selected) {
                ForEach(pins) { pin in
                    Marker(pin.place.title, systemImage: "fork.knife", coordinate: pin.item.placemark.coordinate)
                        .tag(pin.id)
                }
            }
            .safeAreaInset(edge: .bottom) {
                if loading || missing > 0 || selected != nil { footer }
            }
            .navigationTitle("My places")
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { close(nil) }
                }
            }
        }
        .task { await load() }
    }

    @ViewBuilder private var footer: some View {
        VStack(spacing: 8) {
            if loading {
                ProgressView("Loading places")
            } else if missing > 0 {
                Text("\(missing) of \(places.count) places could not be shown. They are still in your list.")
                    .font(.footnote)
            }
            if let place = places.first(where: { $0.id == selected }) {
                Button("Open \(place.title)") { close(place.id) }
                    .buttonStyle(.borderedProminent)
            }
        }
        .padding()
        .frame(maxWidth: .infinity)
        .background(.regularMaterial)
    }

    private func load() async {
        // One at a time: a burst of lookups is what triggers Apple's rate limit.
        for place in places {
            if Task.isCancelled { return }
            if let item = try? await PlaceSearch.shared.mapItem(place.providerPlaceId) {
                pins.append(Pin(place: place, item: item))
            } else {
                missing += 1
            }
        }
        loading = false
    }
}
