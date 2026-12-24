import XCTest

final class CueEngineTests: XCTestCase {
    private let zones = [
        HeartRateZone(index: 0, name: "Recovery", min: 100, max: 130),
        HeartRateZone(index: 1, name: "Endurance", min: 131, max: 150),
        HeartRateZone(index: 2, name: "Tempo", min: 151, max: 165),
        HeartRateZone(index: 3, name: "Threshold", min: 166, max: 178),
        HeartRateZone(index: 4, name: "VO2 Max", min: 179, max: 195),
    ]

    private func run(_ engine: inout CueEngine, bpm: Double, from start: Int, to end: Int,
                     distance: Double = 0) -> [Cue] {
        (start...end).compactMap {
            engine.evaluate(LiveSample(elapsed: TimeInterval($0), heartRate: bpm, distance: distance))
        }
    }

    func testZoneNumber() {
        XCTAssertEqual(zones.zoneNumber(for: 140), 2)
        XCTAssertEqual(zones.zoneNumber(for: 210), 5)
        XCTAssertNil(zones.zoneNumber(for: 80))
    }

    func testAboveTargetNeedsToLastBeforeCue() {
        var engine = CueEngine(zones: zones, targetZone: 2)
        XCTAssertTrue(run(&engine, bpm: 158, from: 0, to: 29).isEmpty)
        let cues = run(&engine, bpm: 158, from: 30, to: 30)
        XCTAssertEqual(cues.first?.kind, .slowDown)
    }

    func testBackInZoneResetsTheTimer() {
        var engine = CueEngine(zones: zones, targetZone: 2)
        _ = run(&engine, bpm: 158, from: 0, to: 20)
        _ = run(&engine, bpm: 140, from: 21, to: 21)
        XCTAssertTrue(run(&engine, bpm: 158, from: 22, to: 50).isEmpty)
    }

    func testCooldownBetweenHeartRateCues() {
        var engine = CueEngine(zones: zones, targetZone: 2)
        let cues = run(&engine, bpm: 158, from: 0, to: 100)
        // One cue at 30 s, the next one is only allowed after the 90 s cooldown.
        XCTAssertEqual(cues.count, 1)
        XCTAssertEqual(run(&engine, bpm: 158, from: 101, to: 160).count, 1)
    }

    func testNoSpeedUpDuringWarmUp() {
        var engine = CueEngine(zones: zones, targetZone: 3)
        XCTAssertTrue(run(&engine, bpm: 120, from: 0, to: 299).isEmpty)
        let cues = run(&engine, bpm: 120, from: 300, to: 360)
        XCTAssertEqual(cues.map(\.kind), [.speedUp])
    }

    func testDangerEvenOnFreeRun() {
        var engine = CueEngine(zones: zones, targetZone: nil)
        let cues = run(&engine, bpm: 200, from: 0, to: 0)
        XCTAssertEqual(cues.first?.kind, .danger)
    }

    func testSplitEveryKilometre() {
        var engine = CueEngine(zones: zones, targetZone: nil)
        XCTAssertNil(engine.evaluate(LiveSample(elapsed: 200, heartRate: nil, distance: 900)))
        let cue = engine.evaluate(LiveSample(elapsed: 285, heartRate: nil, distance: 1005))
        XCTAssertEqual(cue, Cue(kind: .split, text: "Kilometre 1, 4:45 per kilometre."))
        XCTAssertNil(engine.evaluate(LiveSample(elapsed: 290, heartRate: nil, distance: 1020)))
    }
}
