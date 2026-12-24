import SwiftUI

/// Pick a target heart rate zone (or a free run) and start.
struct StartView: View {
    @EnvironmentObject private var model: AppModel
    let lastDistance: Double?
    @State private var targetZone: Int? = 2

    var body: some View {
        List {
            if let lastDistance {
                Section {
                    Text("Saved to Health: \(String(format: "%.2f", lastDistance / 1000)) km")
                        .font(.footnote)
                }
            }
            Section("Target") {
                Picker("Heart rate zone", selection: $targetZone) {
                    Text("Free run").tag(Int?.none)
                    ForEach(model.zones) { zone in
                        Text("Z\(zone.number) \(zone.name)").tag(Int?.some(zone.number))
                    }
                }
                Toggle("AI coach", isOn: $model.liveCoachEnabled)
            }
            if let error = model.zonesError {
                Text(error).font(.footnote).foregroundStyle(.orange)
            }
            Button {
                Task { await model.startWorkout(targetZone: targetZone) }
            } label: {
                Label("Start run", systemImage: "figure.run")
            }
            .tint(.green)
            Section {
                Button("Unpair", role: .destructive) { model.unpair() }
            }
        }
        .navigationTitle("OpenAthlete")
        .task { if model.zones.isEmpty { await model.loadZones() } }
    }
}
