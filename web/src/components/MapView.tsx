import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import type { Call, Incident, Zone, Point } from '../lib/types'
import { CATEGORY } from '../lib/types'

const TASHKENT: [number, number] = [41.3, 69.26]

function FlyTo({ point, zoom = 15 }: { point: Point | null; zoom?: number }) {
  const map = useMap()
  useEffect(() => { if (point) map.flyTo([point.lat, point.lng], zoom, { duration: 0.8 }) }, [point?.lat, point?.lng, zoom, map])
  return null
}

export default function MapView({ incidents, zones, call, focus, height = '100%', zoom = 11 }: {
  incidents: Incident[]; zones: Zone[]; call?: Call | null; focus?: Point | null; height?: string; zoom?: number
}) {
  return (
    <div style={{ height }} className="overflow-hidden rounded-xl ring-1 ring-white/10">
      <MapContainer center={TASHKENT} zoom={zoom} zoomControl={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          attribution='Tiles &copy; Esri'
          maxZoom={16}
        />
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
          maxZoom={16}
        />
        {zones.filter((z) => z.active).map((z) => (
          <Circle key={z.id} center={[z.center.lat, z.center.lng]} radius={z.radius}
            pathOptions={{ color: '#f43f5e', fillColor: '#f43f5e', fillOpacity: 0.12, weight: 2, dashArray: '6 6' }}>
            <Tooltip>Зона: {z.title}</Tooltip>
          </Circle>
        ))}
        {incidents.filter((i) => i.location).map((i) => (
          <CircleMarker key={i.id} center={[i.location!.lat, i.location!.lng]} radius={i.priority === 1 ? 9 : 7}
            pathOptions={{ color: '#0b1220', weight: 2, fillColor: CATEGORY[i.category]?.color ?? '#94a3b8', fillOpacity: 0.95 }}>
            <Tooltip>{i.id} · {i.title} · {i.address}</Tooltip>
          </CircleMarker>
        ))}
        {call?.gps && (
          <CircleMarker center={[call.gps.lat, call.gps.lng]} radius={10} pathOptions={{ color: '#22d3ee', weight: 3, fillOpacity: 0.15 }}>
            <Tooltip permanent direction="top" offset={[0, -8]}>GPS звонящего</Tooltip>
          </CircleMarker>
        )}
        {call?.speechLoc && (
          <CircleMarker center={[call.speechLoc.lat, call.speechLoc.lng]} radius={10} pathOptions={{ color: '#f43f5e', weight: 3, fillColor: '#f43f5e', fillOpacity: 0.5 }}>
            <Tooltip permanent direction="bottom" offset={[0, 8]}>Из речи: {call.speechLoc.name}</Tooltip>
          </CircleMarker>
        )}
        <FlyTo point={focus ?? null} />
      </MapContainer>
    </div>
  )
}
