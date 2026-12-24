import SwiftUI

@main
struct OpenAthleteWatchApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
        }
    }
}

/// App-wide state: pairing, zones, and the current workout.
@MainActor
final class AppModel: ObservableObject {
    @Published var isPaired = TokenStore.load() != nil
    @Published var zones: [HeartRateZone] = []
    @Published var zonesError: String?
    /// Whether to call the language model coach. The server refuses when the
    /// athlete has not consented, and the watch then turns this off.
    @Published var liveCoachEnabled = UserDefaults.standard.object(forKey: "liveCoachEnabled") as? Bool ?? true {
        didSet { UserDefaults.standard.set(liveCoachEnabled, forKey: "liveCoachEnabled") }
    }

    let workout = WorkoutManager()
    @Published var coach: LiveCoach?

    func pair(code: String) async throws {
        try await APIClient.shared.pair(code: code)
        isPaired = true
        await loadZones()
    }

    func unpair() {
        TokenStore.clear()
        isPaired = false
        zones = []
    }

    func loadZones() async {
        do {
            zones = try await APIClient.shared.heartRateZones()
            zonesError = nil
        } catch APIClient.APIError.notPaired {
            isPaired = false
        } catch {
            zonesError = "Could not load your zones"
        }
    }

    func startWorkout(targetZone: Int?) async {
        await workout.requestAuthorization()
        let coach = LiveCoach(zones: zones, targetZone: targetZone, useModel: liveCoachEnabled)
        self.coach = coach
        workout.onSample = { [weak self, weak coach] sample in
            guard let self, let coach else { return }
            coach.handle(sample, workout: self.workout)
        }
        await workout.start()
    }

    func endWorkout() {
        workout.end()
        workout.onSample = nil
    }
}
