import MapLibre
import SwiftUI
import UIKit

struct MapPreviewView: UIViewRepresentable {
    var geometry: OdoGeoJsonLineString?
    var start: OdoStart

    func makeUIView(context: Context) -> MLNMapView {
        let styleURL: URL = {
            if let bundled = Bundle.main.url(forResource: "kinetic", withExtension: "json") {
                return bundled
            }
            return URL(string: "https://tiles.openfreemap.org/styles/liberty")!
        }()
        let map = MLNMapView(frame: .zero, styleURL: styleURL)
        map.logoView.isHidden = false
        map.attributionButton.isHidden = false
        map.setCenter(
            CLLocationCoordinate2D(latitude: start.latitude, longitude: start.longitude),
            zoomLevel: 11,
            animated: false
        )
        context.coordinator.mapView = map
        return map
    }

    func updateUIView(_ mapView: MLNMapView, context: Context) {
        context.coordinator.update(geometry: geometry, on: mapView)
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    final class Coordinator: NSObject, MLNMapViewDelegate {
        var mapView: MLNMapView?
        private let sourceId = "odo-preview"
        private let layerId = "odo-preview-line"
        private var pendingGeometry: OdoGeoJsonLineString?

        func update(geometry: OdoGeoJsonLineString?, on mapView: MLNMapView) {
            pendingGeometry = geometry
            mapView.delegate = self
            guard mapView.style != nil else { return }
            applyPending(on: mapView)
        }

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            applyPending(on: mapView)
        }

        private func applyPending(on mapView: MLNMapView) {
            guard let style = mapView.style else { return }
            if let existing = style.layer(withIdentifier: layerId) {
                style.removeLayer(existing)
            }
            if let existing = style.source(withIdentifier: sourceId) {
                style.removeSource(existing)
            }
            guard let geometry = pendingGeometry, !geometry.coordinates.isEmpty else { return }

            var coordinates = geometry.coordinates.map {
                CLLocationCoordinate2D(latitude: $0[1], longitude: $0[0])
            }
            let polyline = MLNPolylineFeature(coordinates: &coordinates, count: UInt(coordinates.count))
            let source = MLNShapeSource(identifier: sourceId, features: [polyline], options: nil)
            style.addSource(source)

            let layer = MLNLineStyleLayer(identifier: layerId, source: source)
            layer.lineColor = NSExpression(forConstantValue: UIColor.label)
            layer.lineWidth = NSExpression(forConstantValue: NSNumber(value: 3.5))
            style.addLayer(layer)

            mapView.setVisibleCoordinates(
                coordinates,
                count: UInt(coordinates.count),
                edgePadding: UIEdgeInsets(top: 48, left: 40, bottom: 48, right: 40),
                animated: true
            )
        }
    }
}
