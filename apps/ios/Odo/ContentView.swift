import SwiftUI

struct ContentView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("odo")
                .font(.system(size: 34, weight: .bold))
            Text("iOS shell — Start → Mood → Generate lands next.")
                .foregroundStyle(Color.Odo.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(24)
        .background(Color.Odo.paper)
    }
}

#Preview {
    ContentView()
}
