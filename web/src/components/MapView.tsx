import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import type { Call, Incident, Zone, Point } from '../lib/types'
import { CATEGORY } from '../lib/types'
import { useTheme } from '../lib/theme'
import { pick, tr } from '../lib/i18n'

const TASHKENT: [number, number] = [41.3, 69.26]

function FlyTo({ point, zoom = 15 }: { point: Point | null; zoom?: number }) {
  const map = useMap()
  // Без анимации: если вкладка в фоне, анимация полёта может застрять на полпути
  useEffect(() => { if (point) map.setView([point.lat, point.lng], zoom, { animate: false }) }, [point?.lat, point?.lng, zoom, map])
  return null
}
// Leaflet не знает, что контейнер поменял размер (переключение вкладок), поэтому подсказываем
function Resize() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(el)
    return () => ro.disconnect()
  }, [map])
  return null
}

export default function MapView({ incidents, zones, call, focus, zoom = 11, className = '' }: {
  incidents: Incident[]; zones: Zone[]; call?: Call | null; focus?: Point | null; zoom?: number; className?: string
}) {
  const [theme] = useTheme()
  const base = theme === 'light' ? 'World_Light_Gray' : 'World_Dark_Gray'
  const ring = theme === 'light' ? '#ffffff' : '#191e27'
  return (
    <div className={`h-full w-full overflow-hidden ${className}`}>
      <MapContainer center={TASHKENT} zoom={zoom} zoomControl={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer key={base} url={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${base}_Base/MapServer/tile/{z}/{y}/{x}`} attribution="Tiles &copy; Esri" maxZoom={16} />
        <TileLayer key={base + 'r'} url={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${base}_Reference/MapServer/tile/{z}/{y}/{x}`} maxZoom={16} />
        {zones.filter((z) => z.active).map((z) => (
          <Circle key={z.id} center={[z.center.lat, z.center.lng]} radius={z.radius}
            pathOptions={{ color: '#e4543f', fillColor: '#e4543f', fillOpacity: 0.08, weight: 1.5, dashArray: '4 5' }}>
            <Tooltip>{tr('Зона ИИ-линии: {z}', { z: pick(z, 'title') })}</Tooltip>
          </Circle>
        ))}
        {incidents.filter((i) => i.location).map((i) => (
          <CircleMarker key={i.id} center={[i.location!.lat, i.location!.lng]} radius={i.priority === 1 ? 7 : 5.5}
            pathOptions={{ color: ring, weight: 2, fillColor: CATEGORY[i.category]?.color ?? '#8c95a1', fillOpacity: 1 }}>
            <Tooltip>{i.id} · {pick(i, 'title')}</Tooltip>
          </CircleMarker>
        ))}
        {call?.gps && (
          <CircleMarker center={[call.gps.lat, call.gps.lng]} radius={9} pathOptions={{ color: '#6aa8ff', weight: 2, fillColor: '#6aa8ff', fillOpacity: 0.15 }}>
            <Tooltip permanent direction="top" offset={[0, -6]}>GPS</Tooltip>
          </CircleMarker>
        )}
        {call?.speechLoc && (
          <CircleMarker center={[call.speechLoc.lat, call.speechLoc.lng]} radius={8} pathOptions={{ color: ring, weight: 2.5, fillColor: '#2bbfac', fillOpacity: 0.9 }}>
            <Tooltip permanent direction="bottom" offset={[0, 6]}>{tr('Из речи')}</Tooltip>
          </CircleMarker>
        )}
        <FlyTo point={focus ?? null} />
        <Resize />
      </MapContainer>
    </div>
  )
}
