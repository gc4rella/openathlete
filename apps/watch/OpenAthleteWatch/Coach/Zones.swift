import Foundation

/// One heart rate zone, as defined in the athlete's OpenAthlete settings.
struct HeartRateZone: Codable, Equatable, Identifiable {
    /// 0-based index, as stored by the API. Zone "1" for the athlete is index 0.
    let index: Int
    let name: String
    let min: Double
    let max: Double

    var id: Int { index }
    var number: Int { index + 1 }

    func contains(_ bpm: Double) -> Bool { bpm >= min && bpm <= max }
}

extension Array where Element == HeartRateZone {
    /// The 1-based zone number for a heart rate, or nil when outside all zones.
    func zoneNumber(for bpm: Double) -> Int? {
        let sorted = self.sorted { $0.index < $1.index }
        if let zone = sorted.first(where: { $0.contains(bpm) }) { return zone.number }
        if let top = sorted.last, bpm > top.max { return top.number }
        return nil
    }
}
