import ImageIO
import OdoKit
import PhotosUI
import SwiftUI

/// The way in sections. The one being read is highlighted on the map.
struct PreviewView: View {
    @Environment(OdoModel.self) private var odo
    @Environment(RouteFocus.self) private var focus
    let route: Route
    let conditions: Conditions?
    @State private var photos: [Photo] = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Preview")
                    .font(.odo(28, bold: true, style: .title))
                    .accessibilityAddTraits(.isHeader)
                    .padding(.bottom, 18)
                VStack(spacing: 0) {
                    ForEach(route.sections.indices, id: \.self) { index in
                        SectionRow(
                            route: route,
                            section: route.sections[index],
                            conditions: conditions?.sections.indices.contains(index) == true ? conditions?.sections[index] : nil,
                            photo: photo(in: route.sections[index]),
                            active: focus.stretch == route.sections[index].stretch,
                            last: index == route.sections.count - 1,
                            onShared: { await loadPhotos() }
                        )
                    }
                }
                .scrollTargetLayout()
            }
            .padding(.horizontal, 20)
            .padding(.top, 22)
            // Room for the last section to reach the top, where it counts as being read.
            .padding(.bottom, 220)
        }
        .onScrollTargetVisibilityChange(idType: Int.self, threshold: 0.35) { visible in
            if let first = visible.min() { focus.stretch = route.sections[first].stretch }
        }
        .onAppear { focus.stretch = route.sections.first?.stretch }
        .task { await loadPhotos() }
    }

    private func photo(in section: RouteSection) -> Photo? {
        let inside = photos.filter { $0.at >= section.from && $0.at < section.to }
        return inside.first { $0.source == .rider } ?? inside.first
    }

    /// Photos are a nice extra, so the preview says nothing when there are none.
    private func loadPhotos() async {
        photos = (try? await odo.client.photos(route: route.id)) ?? photos
    }
}

private struct SectionRow: View {
    let route: Route
    let section: RouteSection
    let conditions: SectionConditions?
    let photo: Photo?
    let active: Bool
    let last: Bool
    let onShared: () async -> Void
    @State private var open = false

    var body: some View {
        HStack(alignment: .top, spacing: 16) {
            timeline
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text(section.name).font(.odo(19, bold: true)).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Text(Format.range(section.stretch)).font(.numbers(13)).foregroundStyle(Palette.textMuted)
                }
                if let conditions { ConditionsCard(conditions: conditions) }
                elevation
                if let photo { PhotoCard(photo: photo) }
                AddPhotoButton(position: route.track.point(at: (section.from + section.to) / 2).position, onShared: onShared)
            }
            .padding(.bottom, 34)
        }
    }

    private var timeline: some View {
        ZStack(alignment: .top) {
            if !last { Palette.primary.opacity(0.35).frame(width: 3).padding(.top, 14) }
            Circle()
                .fill(active ? Palette.primary : Color(hex: "#8FC7B2"))
                .frame(width: 12, height: 12)
                .overlay {
                    if active { Circle().stroke(Palette.primary, lineWidth: 2).padding(-5) }
                }
                .background { Circle().fill(Palette.background).padding(-4) }
                .padding(.top, 7)
        }
        .frame(width: 22)
        .animation(.smooth(duration: 0.2), value: active)
        .accessibilityHidden(true)
    }

    private var elevation: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button {
                withAnimation(.smooth(duration: 0.25)) { open.toggle() }
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Elevation").font(.odo(16, bold: true))
                        Text(section.elevationSummary)
                            .font(.odo(14))
                            .foregroundStyle(Palette.textMuted)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer()
                    Image(systemName: "chevron.down").rotationEffect(.degrees(open ? 180 : 0))
                }
                .contentShape(.rect)
            }
            .buttonStyle(.press)
            .accessibilityValue(open ? "Open" : "Closed")
            if open {
                ElevationChart(
                    track: route.track,
                    climbs: route.climbs.filter { $0.to > section.from && $0.from < section.to },
                    stretch: section.stretch
                )
                .frame(height: 130)
            }
        }
        .padding(16)
        .card(radius: 18)
    }
}

private struct ConditionsCard: View {
    let conditions: SectionConditions

    var body: some View {
        HStack(spacing: 0) {
            Group {
                if let weather = conditions.weather {
                    half(weather.title, "\(Int(weather.temperature.rounded()))°C") {
                        SkyIcon(sky: weather.sky, night: weather.night)
                    }
                } else {
                    Text("No forecast yet").font(.odo(15)).foregroundStyle(Palette.textMuted)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Divider().padding(.trailing, 14)
            half(conditions.trafficTitle, conditions.trafficText) { bars }.frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(14)
        .card(radius: 18)
    }

    private func half(_ title: String, _ text: String, @ViewBuilder icon: () -> some View) -> some View {
        HStack(spacing: 10) {
            icon()
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.odo(15, bold: true)).fixedSize(horizontal: false, vertical: true)
                Text(text).font(.odo(14)).foregroundStyle(Palette.textMuted)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var bars: some View {
        let level = conditions.traffic.level
        let color = [Palette.roadCycleway, Color(hex: "#E6A23E"), Palette.climbExtreme][level - 1]
        return HStack(alignment: .bottom, spacing: 4) {
            ForEach(1...3, id: \.self) { bar in
                Capsule().fill(bar <= level ? color : Color(hex: "#DFE4E2")).frame(width: 6, height: Double(bar) * 8)
            }
        }
        .accessibilityHidden(true)
    }
}

private struct PhotoCard: View {
    @Environment(OdoModel.self) private var odo
    let photo: Photo

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color(hex: "#E9EFEC")
                .aspectRatio(4 / 3, contentMode: .fit)
                .overlay {
                    AsyncImage(url: odo.client.resolve(photo.url)) { image in
                        image.resizable().scaledToFill()
                    } placeholder: {
                        ProgressView()
                    }
                }
                .clipped()
                .accessibilityLabel("Photo taken along this section")
            Group {
                if let source = photo.creditUrl.flatMap(URL.init(string:)) {
                    Link(photo.credit, destination: source)
                } else {
                    Text(photo.credit)
                }
            }
            .font(.odo(12, style: .caption))
            .foregroundStyle(Palette.textMuted)
            .lineLimit(1)
            .padding(12)
        }
        .background(.white)
        .clipShape(.rect(cornerRadius: 18))
    }
}

private struct AddPhotoButton: View {
    @Environment(OdoModel.self) private var odo
    let position: LatLon
    let onShared: () async -> Void
    @State private var choosing = false
    @State private var picked: PhotosPickerItem?
    @State private var busy = false
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                choosing = true
            } label: {
                HStack(spacing: 8) {
                    if busy { ProgressView() } else { Image(systemName: "camera") }
                    Text("Add a photo")
                }
                .font(.odo(15, bold: true))
                .foregroundStyle(Palette.primary)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(Palette.primaryTint, in: .capsule)
            }
            .buttonStyle(.press)
            .disabled(busy)
            .photosPicker(isPresented: $choosing, selection: $picked, matching: .images)
            Problem(message: problem)
        }
        .onChange(of: picked) {
            guard let picked else { return }
            Task { await share(picked) }
        }
    }

    private func share(_ item: PhotosPickerItem) async {
        busy = true
        defer {
            busy = false
            picked = nil
        }
        do {
            guard let data = try await item.loadTransferable(type: Data.self), let small = Self.shrink(data) else {
                problem = "This photo could not be read. Try another one."
                return
            }
            try await odo.client.share(PhotoInput(position: position, jpeg: small))
            problem = nil
            await onShared()
        } catch {
            problem = error.localizedDescription
        }
    }

    /// Redraws a photo small enough to share. That also drops its metadata, such as where else it was taken.
    private static func shrink(_ data: Data) -> Data? {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1600,
        ]
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
            let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        else { return nil }
        return UIImage(cgImage: image).jpegData(compressionQuality: 0.8)
    }
}
