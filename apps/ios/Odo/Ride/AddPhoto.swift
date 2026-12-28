import ImageIO
import OdoKit
import PhotosUI
import SwiftUI

/// Photos belong to a place, so the rider says on which part of the way this one was taken.
struct AddPhoto: View {
    @Environment(OdoModel.self) private var odo
    let route: Route
    @State private var section = 0
    @State private var choosing = false
    @State private var picked: PhotosPickerItem?
    @State private var busy = false
    @State private var shared = false
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            FieldLabel(text: "A photo of the way")
            HStack(spacing: 8) {
                Menu {
                    Picker("Where you took it", selection: $section) {
                        ForEach(route.sections.indices, id: \.self) { index in
                            Text("\(route.sections[index].name), \(Format.range(route.sections[index].stretch))")
                        }
                    }
                } label: {
                    HStack {
                        Text(route.sections.indices.contains(section) ? route.sections[section].name : route.name).lineLimit(1)
                        Spacer(minLength: 4)
                        Image(systemName: "chevron.up.chevron.down").font(.system(size: 12, weight: .semibold))
                    }
                    .foregroundStyle(Palette.text)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 48)
                    .background(Palette.surface, in: .rect(cornerRadius: 16))
                    .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(Color(hex: "#CFD7D1")) }
                }
                .accessibilityLabel("Where you took it")
                Button {
                    choosing = true
                } label: {
                    HStack(spacing: 8) {
                        if busy { ProgressView() } else { Image(systemName: "camera") }
                        Text("Add a photo").fixedSize()
                    }
                    .font(.odo(15, bold: true))
                    .foregroundStyle(Palette.primaryDeep)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 48)
                    .background(Palette.primaryTint, in: .capsule)
                }
                .buttonStyle(.press)
                .disabled(busy)
                .photosPicker(isPresented: $choosing, selection: $picked, matching: .images)
            }
            if shared {
                Text("Thank you. The next riders will see it.").font(.odo(15)).foregroundStyle(Palette.textMuted)
            }
            Problem(message: problem)
        }
        .onChange(of: picked) {
            guard let picked else { return }
            Task { await share(picked) }
        }
    }

    private var position: LatLon {
        guard route.sections.indices.contains(section) else { return route.start }
        let part = route.sections[section]
        return route.track.point(at: (part.from + part.to) / 2).position
    }

    private func share(_ item: PhotosPickerItem) async {
        (busy, shared, problem) = (true, false, nil)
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
            shared = true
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
