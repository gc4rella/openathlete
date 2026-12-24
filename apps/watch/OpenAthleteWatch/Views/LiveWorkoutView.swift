import SwiftUI

/// Live stats, the last cue, and controls.
struct LiveWorkoutView: View {
    @ObservedObject var workout: WorkoutManager
    @ObservedObject var coach: LiveCoach
    @EnvironmentObject private var model: AppModel

    var body: some View {
        TabView {
            stats
            controls
        }
        .tabViewStyle(.verticalPage)
        .navigationBarBackButtonHidden(true)
    }

    private var stats: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(Self.duration(workout.elapsed))
                .font(.system(.title2, design: .rounded).monospacedDigit())
                .foregroundStyle(.yellow)
            Text(workout.heartRate.map { "\(Int($0.rounded())) bpm" } ?? "-- bpm")
                .font(.system(.title3, design: .rounded).monospacedDigit())
            Text(String(format: "%.2f km", workout.distance / 1000))
                .font(.system(.title3, design: .rounded).monospacedDigit())
            Text(Self.pace(workout.speed))
                .font(.system(.body, design: .rounded).monospacedDigit())
            if let cue = coach.lastCue {
                Text(cue.text)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(3)
            }
            if let status = coach.coachStatus {
                Text(status).font(.caption2).foregroundStyle(.orange)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var controls: some View {
        VStack(spacing: 8) {
            if coach.useModel {
                Button {
                    coach.askModel(.asked, workout: workout)
                } label: {
                    Label("Ask coach", systemImage: "waveform")
                }
            }
            Button {
                workout.state == .paused ? workout.resume() : workout.pause()
            } label: {
                Label(workout.state == .paused ? "Resume" : "Pause",
                      systemImage: workout.state == .paused ? "play.fill" : "pause.fill")
            }
            Button(role: .destructive) {
                model.endWorkout()
            } label: {
                Label("End", systemImage: "xmark")
            }
        }
    }

    static func duration(_ t: TimeInterval) -> String {
        let s = Int(t)
        return s >= 3600
            ? String(format: "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
            : String(format: "%02d:%02d", s / 60, s % 60)
    }

    static func pace(_ speed: Double?) -> String {
        guard let speed, speed > 0.5 else { return "--:-- /km" }
        let secondsPerKm = Int((1000 / speed).rounded())
        return String(format: "%d:%02d /km", secondsPerKm / 60, secondsPerKm % 60)
    }
}
