import SwiftUI

struct ExportSheet: View {
    var busy: Bool = false
    var onExportGpx: () -> Void
    var onClose: () -> Void

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text("Saves an odo Route first, then shares GPX. No Connection required. Deep Strava or Garmin publish is not part of this Export.")
                    .font(.footnote)
                    .foregroundStyle(Color.Odo.muted)
                Button {
                    onExportGpx()
                } label: {
                    Text("Share GPX")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(Color.Odo.ink)
                        .foregroundStyle(Color.Odo.paper)
                        .clipShape(RoundedRectangle(cornerRadius: 4))
                }
                .disabled(busy)
                Spacer()
            }
            .padding(24)
            .background(Color.Odo.paper)
            .navigationTitle("Export")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", action: onClose)
                }
            }
        }
    }
}
