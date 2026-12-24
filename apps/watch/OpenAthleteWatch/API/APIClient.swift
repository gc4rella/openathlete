import Foundation

/// Talks to the OpenAthlete API: pairing, token refresh, athlete zones and
/// live coaching cues.
actor APIClient {
    static let shared = APIClient()

    enum APIError: Error {
        case notPaired
        case unauthorized
        case consentMissing
        case http(Int)
    }

    private let baseURL: URL
    private let session: URLSession

    init(baseURL: URL = APIClient.configuredBaseURL) {
        self.baseURL = baseURL
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 6
        config.waitsForConnectivity = false
        self.session = URLSession(configuration: config)
    }

    static var configuredBaseURL: URL {
        let raw = Bundle.main.object(forInfoDictionaryKey: "OAApiBaseURL") as? String
        return URL(string: raw ?? "") ?? URL(string: "https://api.openathlete.org")!
    }

    // MARK: Pairing

    func pair(code: String) async throws {
        let tokens: TokenStore.Tokens = try await send(
            "live-coach/pair", method: "POST", body: ["code": code], authorized: false)
        TokenStore.save(tokens)
    }

    // MARK: Athlete

    private struct AthleteResponse: Decodable {
        struct Zone: Decodable {
            struct Value: Decodable {
                let min: Double
                let max: Double
                let sports: [String]
            }

            let index: Int
            let name: String
            let type: String
            let values: [Value]
        }

        let trainingZones: [Zone]?
    }

    /// Heart rate zones for running, from the athlete's profile.
    func heartRateZones(sport: String = "RUNNING") async throws -> [HeartRateZone] {
        let athlete: AthleteResponse = try await send("athlete/me")
        return (athlete.trainingZones ?? [])
            .filter { $0.type == "HEARTRATE" }
            .compactMap { zone in
                let value = zone.values.first { $0.sports.contains(sport) }
                    ?? zone.values.first { $0.sports.isEmpty }
                return value.map {
                    HeartRateZone(index: zone.index, name: zone.name, min: $0.min, max: $0.max)
                }
            }
    }

    // MARK: Live coaching

    struct CueResponse: Decodable {
        let message: String?
        let skipped: String?
    }

    func cue(for snapshot: LiveCoachSnapshot) async throws -> String? {
        let response: CueResponse = try await send("live-coach/cue", method: "POST", body: snapshot)
        return response.message
    }

    // MARK: Plumbing

    private struct Empty: Encodable {}

    private func send<Response: Decodable>(
        _ path: String,
        method: String = "GET",
        authorized: Bool = true,
        retryOnUnauthorized: Bool = true
    ) async throws -> Response {
        try await send(path, method: method, body: Optional<Empty>.none,
                       authorized: authorized, retryOnUnauthorized: retryOnUnauthorized)
    }

    private func send<Body: Encodable, Response: Decodable>(
        _ path: String,
        method: String = "GET",
        body: Body?,
        authorized: Bool = true,
        retryOnUnauthorized: Bool = true
    ) async throws -> Response {
        var request = URLRequest(url: baseURL.appendingPathComponent(path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        if authorized {
            guard let tokens = TokenStore.load() else { throw APIError.notPaired }
            request.setValue("Bearer \(tokens.accessToken)", forHTTPHeaderField: "Authorization")
        }

        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0

        switch status {
        case 200..<300:
            return try JSONDecoder().decode(Response.self, from: data)
        case 401 where authorized && retryOnUnauthorized:
            try await refreshTokens()
            return try await send(path, method: method, body: body,
                                  authorized: authorized, retryOnUnauthorized: false)
        case 401:
            throw APIError.unauthorized
        case 403 where path == "live-coach/cue":
            throw APIError.consentMissing
        default:
            throw APIError.http(status)
        }
    }

    private func refreshTokens() async throws {
        guard let tokens = TokenStore.load() else { throw APIError.notPaired }
        do {
            let fresh: TokenStore.Tokens = try await send(
                "auth/refresh-token", method: "POST",
                body: ["refreshToken": tokens.refreshToken],
                authorized: false, retryOnUnauthorized: false)
            TokenStore.save(fresh)
        } catch APIError.unauthorized {
            // Refresh token expired or revoked: the athlete has to pair again.
            TokenStore.clear()
            throw APIError.notPaired
        }
    }
}

/// Mirrors `liveCoachSnapshotDtoSchema` in libs/shared.
struct LiveCoachSnapshot: Encodable {
    struct HeartRate: Encodable {
        var current: Double?
        var average: Double?
        var zone: Int?
    }

    struct Pace: Encodable {
        /// Seconds per kilometre.
        var current: Double?
        var average: Double?
    }

    enum Trigger: String, Encodable {
        case periodic = "PERIODIC", stepEnd = "STEP_END", asked = "ASKED"
    }

    var trigger: Trigger
    var sport = "RUNNING"
    var elapsedSec: Double
    var distanceM: Double
    var heartRate: HeartRate?
    var pace: Pace?
    var powerW: Double?
    var recentCues: [String]
    var language: String
}
