import MapLibre
import OdoKit
import SwiftUI

struct MapLine: Equatable {
    var track: [TrackPoint]
    var color: String = "#088559"
    /// Ghosts show where the rest of the route goes without asking for attention.
    var ghost = false
}

nonisolated struct MapMarker: Equatable, Identifiable {
    enum Kind { case home, start, stop, rider, cursor }

    var id: String
    var kind: Kind
    var position: LatLon
    var label = ""
}

/// The odo map with routes and markers on it.
struct RouteMap: UIViewRepresentable {
    var lines: [MapLine]
    var markers: [MapMarker]
    /// The part of the world to show. The camera moves there whenever this changes.
    var frame: [TrackPoint]?
    var center: LatLon
    var padding = UIEdgeInsets(top: 32, left: 32, bottom: 32, right: 32)
    /// Keeps this place in the middle, close enough to see the next turn.
    var follow: LatLon?
    /// How far the button with the map's sources sits from the bottom left, where the top is taken.
    var sourcesAboveBottom: CGFloat?

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> OdoMapView {
        let style = Bundle.main.url(forResource: "map-style", withExtension: "json")
        let map = OdoMapView(frame: .zero, styleURL: style)
        map.delegate = context.coordinator
        map.setCenter(center.coordinate, zoomLevel: 11, animated: false)
        map.logoView.isHidden = true
        map.compassView.isHidden = true
        if let sourcesAboveBottom {
            map.attributionButtonPosition = .bottomLeft
            map.attributionButtonMargins = CGPoint(x: 16, y: sourcesAboveBottom)
        } else {
            map.attributionButtonPosition = .topLeft
        }
        map.isRotateEnabled = false
        map.isPitchEnabled = false
        map.tintColor = UIColor(Palette.primary)
        map.backgroundColor = UIColor(Palette.mapLand)
        let coordinator = context.coordinator
        map.onResize = { [weak coordinator, weak map] in
            if let map { coordinator?.moveCamera(map, animated: false) }
        }
        return map
    }

    func updateUIView(_ map: OdoMapView, context: Context) {
        context.coordinator.update(map, to: self)
    }

    static func dismantleUIView(_ map: OdoMapView, coordinator: Coordinator) {
        map.delegate = nil
    }

    final class Coordinator: NSObject, @MainActor MLNMapViewDelegate {
        private var shown: RouteMap?
        private var annotations: [String: MarkerAnnotation] = [:]
        private var routes: MLNShapeSource?
        private var ghosts: MLNShapeSource?
        private var routeLayer: MLNLineStyleLayer?

        func update(_ map: OdoMapView, to next: RouteMap) {
            let before = shown
            shown = next
            if before?.lines != next.lines { draw() }
            if before?.markers != next.markers { place(next.markers, on: map) }
            if before?.frame != next.frame || before?.padding != next.padding || before?.follow != next.follow {
                moveCamera(map, animated: before != nil && !UIAccessibility.isReduceMotionEnabled)
            }
        }

        func moveCamera(_ map: OdoMapView, animated: Bool) {
            guard let shown, map.bounds.width > 0 else { return }
            if let follow = shown.follow {
                map.setCenter(follow.coordinate, zoomLevel: max(map.zoomLevel, 15.5), animated: animated)
                return
            }
            guard let track = shown.frame, track.count > 1 else { return }
            let lats = track.map(\.lat)
            let lons = track.map(\.lon)
            let bounds = MLNCoordinateBounds(
                sw: CLLocationCoordinate2D(latitude: lats.min() ?? 0, longitude: lons.min() ?? 0),
                ne: CLLocationCoordinate2D(latitude: lats.max() ?? 0, longitude: lons.max() ?? 0)
            )
            map.setVisibleCoordinateBounds(bounds, edgePadding: shown.padding, animated: animated, completionHandler: nil)
        }

        private func draw() {
            guard let lines = shown?.lines, let routes, let ghosts else { return }
            ghosts.shape = shape(of: lines.filter(\.ghost))
            let solid = lines.filter { !$0.ghost }
            routes.shape = shape(of: solid)
            if let color = solid.first?.color {
                routeLayer?.lineColor = NSExpression(forConstantValue: UIColor(Color(hex: color)))
            }
        }

        private func shape(of lines: [MapLine]) -> MLNShape {
            MLNShapeCollectionFeature(shapes: lines.filter { $0.track.count > 1 }.map { line in
                let points = line.track.map(\.position.coordinate)
                return MLNPolylineFeature(coordinates: points, count: UInt(points.count))
            })
        }

        private func place(_ markers: [MapMarker], on map: MLNMapView) {
            let wanted = Set(markers.map(\.id))
            for (id, annotation) in annotations where !wanted.contains(id) {
                map.removeAnnotation(annotation)
                annotations[id] = nil
            }
            for marker in markers {
                if let annotation = annotations[marker.id] {
                    annotation.coordinate = marker.position.coordinate
                } else {
                    let annotation = MarkerAnnotation(marker)
                    annotations[marker.id] = annotation
                    map.addAnnotation(annotation)
                }
            }
        }

        // MARK: MLNMapViewDelegate

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            let ghosts = MLNShapeSource(identifier: "odo-ghosts", shape: nil, options: nil)
            let routes = MLNShapeSource(identifier: "odo-routes", shape: nil, options: nil)
            style.addSource(ghosts)
            style.addSource(routes)
            style.addLayer(line("odo-ghost", ghosts, .white, width: 5))
            style.addLayer(line("odo-casing", routes, .white, width: 8.5))
            let route = line("odo-route", routes, UIColor(Palette.primary), width: 5)
            style.addLayer(route)
            (self.ghosts, self.routes, routeLayer) = (ghosts, routes, route)
            draw()
        }

        private func line(_ id: String, _ source: MLNSource, _ color: UIColor, width: Double) -> MLNLineStyleLayer {
            let layer = MLNLineStyleLayer(identifier: id, source: source)
            layer.lineColor = NSExpression(forConstantValue: color)
            layer.lineWidth = NSExpression(forConstantValue: width)
            layer.lineCap = NSExpression(forConstantValue: "round")
            layer.lineJoin = NSExpression(forConstantValue: "round")
            return layer
        }

        func mapView(_ mapView: MLNMapView, viewFor annotation: any MLNAnnotation) -> MLNAnnotationView? {
            guard let annotation = annotation as? MarkerAnnotation else { return nil }
            return MarkerView(annotation.marker)
        }

        func mapView(_ mapView: MLNMapView, annotationCanShowCallout annotation: any MLNAnnotation) -> Bool { false }
    }
}

/// Tells when it gets its size, because the camera cannot be set before that.
final class OdoMapView: MLNMapView {
    var onResize: (() -> Void)?
    private var size = CGSize.zero

    override func layoutSubviews() {
        super.layoutSubviews()
        if bounds.size != size {
            size = bounds.size
            onResize?()
        }
    }
}

private nonisolated final class MarkerAnnotation: MLNPointAnnotation {
    let marker: MapMarker

    init(_ marker: MapMarker) {
        self.marker = marker
        super.init()
        coordinate = marker.position.coordinate
        title = marker.label
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }
}

private final class MarkerView: MLNAnnotationView {
    init(_ marker: MapMarker) {
        super.init(reuseIdentifier: nil)
        let (size, border, color): (CGFloat, CGFloat, UIColor) =
            switch marker.kind {
            case .home: (36, 0, UIColor(Palette.text))
            case .start, .cursor: (16, 3, UIColor(Palette.text))
            case .stop: (20, 4, UIColor(Palette.primary))
            case .rider: (26, 4, UIColor(Color(hex: "#2F7CF6")))
            }
        frame = CGRect(x: 0, y: 0, width: size, height: size)
        backgroundColor = color
        layer.cornerRadius = size / 2
        layer.borderWidth = border
        layer.borderColor = UIColor.white.cgColor
        layer.shadowOpacity = 0.25
        layer.shadowRadius = 5
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.zPosition = marker.kind == .rider ? 2 : 1
        isUserInteractionEnabled = false
        accessibilityLabel = marker.label
        if marker.kind == .home {
            let symbol = UIImage(systemName: "house", withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .bold))
            let icon = UIImageView(image: symbol)
            icon.tintColor = .white
            icon.contentMode = .center
            icon.frame = bounds
            addSubview(icon)
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }
}

nonisolated extension LatLon {
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }

    init(_ coordinate: CLLocationCoordinate2D) {
        self.init(lat: coordinate.latitude, lon: coordinate.longitude)
    }
}
