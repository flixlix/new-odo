import SwiftUI

struct ContentView: View {
    @StateObject private var model = OdoAppModel()

    var body: some View {
        TabView {
            GenerateRitualView(model: model)
                .tabItem { Label("Generate", systemImage: "bicycle") }
            NavigationStack {
                LibraryView(model: model)
            }
            .tabItem { Label("Library", systemImage: "list.bullet") }
            NavigationStack {
                AccountView(model: model)
            }
            .tabItem { Label("Account", systemImage: "person.crop.circle") }
        }
        .tint(Color.Odo.ink)
        .background(Color.Odo.paper.ignoresSafeArea())
    }
}

#Preview {
    ContentView()
}
