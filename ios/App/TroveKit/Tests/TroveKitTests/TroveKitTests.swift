import Contacts
import Foundation
import MapKit
import Testing
@testable import TroveKit

@Suite struct Links {
    @Test(arguments: [
        ("https://www.instagram.com/p/abc/?igsh=x&utm_source=y", "https://www.instagram.com/p/abc/"),
        ("Look at this https://www.instagram.com/reel/r1/ wow", "https://www.instagram.com/reel/r1/"),
        ("https://example.com/?id=7&fbclid=z", "https://example.com/?id=7"),
    ])
    func keepsTheLinkAndDropsTracking(text: String, expected: String) {
        #expect(LinkExtractor.firstLink(in: text) == expected)
    }

    @Test(arguments: ["no link", "http://insecure.test", "javascript:alert(1)", "https://", ""])
    func rejectsEverythingElse(text: String) {
        #expect(LinkExtractor.firstLink(in: text) == nil)
    }
}

@Suite struct Captures {
    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)

    @Test func survivesRestartUntilRemoved() throws {
        let first = Capture(sourceUrl: "https://a.test", capturedAt: Date(timeIntervalSince1970: 1))
        let second = Capture(sourceUrl: "https://b.test", capturedAt: Date(timeIntervalSince1970: 2))
        try CaptureStore(folder: folder).add(second)
        try CaptureStore(folder: folder).add(first)
        // A new store stands in for the app launching after the extension closed.
        let store = CaptureStore(folder: folder)
        #expect(try store.list() == [first, second])
        try store.remove(first.id)
        try store.remove(first.id)
        #expect(try store.list() == [second])
    }

    @Test func damagedFileDoesNotHideOthers() throws {
        let store = CaptureStore(folder: folder)
        #expect(try store.list().isEmpty)
        let good = Capture(sourceUrl: "https://a.test", capturedAt: Date(timeIntervalSince1970: 1))
        try store.add(good)
        try Data("{".utf8).write(to: folder.appending(path: "broken.json"))
        #expect(try store.list() == [good])
    }

    @Test func limitsSharedText() {
        let capture = Capture(sourceUrl: "https://a.test", sharedText: String(repeating: "a", count: 9000))
        #expect(capture.sharedText.count == 5000)
    }
}

@MainActor @Suite struct Places {
    @Test func mapsAppleFieldsAndAllowsAMissingID() {
        let address = CNMutablePostalAddress()
        address.street = "1234 H St NE"
        address.city = "Washington"
        address.state = "DC"
        let mark = MKPlacemark(coordinate: .init(latitude: 38.9, longitude: -77), postalAddress: address)
        let item = MKMapItem(placemark: mark)
        item.name = "Toki"
        let place = PlaceSearch.candidate(item)
        #expect(place.providerPlaceId == nil)
        #expect(place.name == "Toki")
        #expect(place.city == "Washington")
        #expect(place.region == "DC")
        #expect(PlaceSearch.candidate(item, savedAs: "I-1").providerPlaceId == "I-1")
    }

    @Test func separatesOfflineFromRateLimits() {
        #expect(PlaceSearchError(URLError(.notConnectedToInternet)) == .offline)
        #expect(PlaceSearchError(MKError(.loadingThrottled)) == .rateLimited)
        #expect(PlaceSearchError(MKError(.unknown)) == .failed)
        let wrapped = NSError(
            domain: MKErrorDomain, code: Int(MKError.Code.serverFailure.rawValue),
            userInfo: [NSUnderlyingErrorKey: URLError(.timedOut)]
        )
        #expect(PlaceSearchError(wrapped) == .offline)
    }
}
