import CoreLocation
import MapKit

/// Display-only details, except `providerPlaceId`. No coordinates are included,
/// so the web layer cannot store them by accident.
public struct PlaceCandidate: Equatable, Sendable {
    public let providerPlaceId: String?
    public let name: String
    public let address: String
    public let city: String
    public let region: String
}

public enum PlaceSearchError: String, Error {
    case offline
    case rateLimited = "rate_limited"
    case failed

    public init(_ error: Error) {
        let error = error as NSError
        if error.domain == NSURLErrorDomain {
            self = .offline
        } else if error.domain == MKErrorDomain, error.code == MKError.Code.loadingThrottled.rawValue {
            self = .rateLimited
        } else if let cause = error.userInfo[NSUnderlyingErrorKey] as? Error {
            self = PlaceSearchError(cause)
        } else {
            self = .failed
        }
    }
}

@MainActor
public final class PlaceSearch {
    public static let shared = PlaceSearch()
    static let categories: [MKPointOfInterestCategory] = [
        .restaurant, .cafe, .bakery, .brewery, .winery, .distillery, .foodMarket, .nightlife,
    ]
    /// Memory only. Apple's terms restrict keeping map data.
    private var resolved: [String: MKMapItem] = [:]

    public func search(_ query: String, near: String?) async throws -> [PlaceCandidate] {
        let request = MKLocalSearch.Request()
        // The typed city goes into the query, so no location permission is needed.
        request.naturalLanguageQuery = [query, near].compactMap { $0 }
            .filter { !$0.isEmpty }.joined(separator: ", ")
        request.resultTypes = .pointOfInterest
        request.pointOfInterestFilter = MKPointOfInterestFilter(including: Self.categories)
        do {
            let response = try await MKLocalSearch(request: request).start()
            return response.mapItems.prefix(10).map(Self.candidate)
        } catch let error as MKError where error.code == .placemarkNotFound {
            return [] // Apple reports "no results" as an error.
        } catch {
            throw PlaceSearchError(error)
        }
    }

    public func mapItem(_ id: String) async throws -> MKMapItem? {
        if let item = resolved[id] { return item }
        guard let identifier = MKMapItem.Identifier(rawValue: id) else { return nil }
        let item = try await MKMapItemRequest(mapItemIdentifier: identifier).mapItem
        resolved[id] = item
        return item
    }

    public func resolve(_ ids: [String]) async throws -> [PlaceCandidate] {
        var found: [PlaceCandidate] = []
        for id in ids {
            do {
                if let item = try await mapItem(id) { found.append(Self.candidate(item, savedAs: id)) }
            } catch let error as MKError where error.code == .placemarkNotFound {
                continue // The place closed or was removed from Apple Maps.
            } catch {
                throw PlaceSearchError(error)
            }
        }
        return found
    }

    static func candidate(_ item: MKMapItem) -> PlaceCandidate {
        candidate(item, savedAs: item.identifier?.rawValue)
    }

    /// Apple can answer with a newer ID for the same place. Keep the one we asked
    /// for, so the result still matches the saved row.
    static func candidate(_ item: MKMapItem, savedAs id: String?) -> PlaceCandidate {
        let mark = item.placemark
        return PlaceCandidate(
            providerPlaceId: id,
            name: item.name ?? "",
            address: [mark.subThoroughfare, mark.thoroughfare].compactMap { $0 }.joined(separator: " "),
            city: mark.locality ?? "",
            region: mark.administrativeArea ?? ""
        )
    }
}
