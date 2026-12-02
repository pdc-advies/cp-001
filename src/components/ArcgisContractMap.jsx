'use client'

import { useEffect, useRef, useState } from 'react'
import Map from '@arcgis/core/Map.js'
import MapView from '@arcgis/core/views/MapView.js'
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js'
import WMSLayer from '@arcgis/core/layers/WMSLayer.js'
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js'
import '@arcgis/core/assets/esri/themes/light/main.css'
import { KAART_STATUS } from '@/lib/gebiedStatus'
import { OVERZICHT_SCHAAL, pointRenderer, toPointGraphics, EDIT_ACTION_ID, contractFields, contractLabels, contractPopup, statusRenderer, toGraphics } from '@/lib/esriContracts'

const CADASTRAL_WMS = 'https://service.pdok.nl/kadaster/kadastralekaart/wms/v5_0'
// Digitale Vlaanderen, Actueel Digitaal Percelenplan. De federale CadGIS-dienst (minfin.fgov.be) is niet meer bereikbaar.
const BE_CADASTRE_WMS = 'https://geo.api.vlaanderen.be/Adpf/wms'

// ArcGIS-kaart met de contracten als FeatureLayer. Alleen client-side laden (next/dynamic, ssr: false).
export default function ArcgisContractMap({ features, visibleIds, selectedId, onSelect, onEdit, legend, zoomRequest = 0 }) {
  const containerRef = useRef(null)
  const viewRef = useRef(null)
  const layerRef = useRef(null)
  const pointsRef = useRef(null)
  const cadastreRef = useRef(null)
  const onSelectRef = useRef(onSelect)
  const onEditRef = useRef(onEdit)
  const fittedRef = useRef(false)
  const [layerView, setLayerView] = useState(null)
  const [showCadastre, setShowCadastre] = useState(true)

  useEffect(() => {
    onSelectRef.current = onSelect
    onEditRef.current = onEdit
  }, [onSelect, onEdit])

  useEffect(() => {
    const cadastreNL = new WMSLayer({
      url: CADASTRAL_WMS,
      sublayers: [{ name: 'Kadastralekaart' }],
      title: 'Kadastrale kaart NL (PDOK)',
      opacity: 0.7,
    })
    // Vlaamse percelen: grenzen (GrAdpf) en perceelnummers (LblAdpf), alleen bij inzoomen
    const cadastreBE = new WMSLayer({
      url: BE_CADASTRE_WMS,
      title: 'Kadastrale percelen BE (Digitaal Vlaanderen)',
      sublayers: [{ name: 'GrAdpf' }, { name: 'LblAdpf' }],
      minScale: 6000,
      opacity: 0.7,
    })
    cadastreRef.current = [cadastreNL, cadastreBE]

    const view = new MapView({
      container: containerRef.current,
      map: new Map({ basemap: 'osm', layers: [cadastreNL, cadastreBE] }),
      center: [3.8, 51.28], // Kanaalzone Vlissingen–Terneuzen–Gent
      zoom: 10,
    })
    viewRef.current = view
    view.when().catch(() => {}) // kaart al opgeruimd voordat hij klaar was (AbortError)

    view.on('click', async (event) => {
      const { results } = await view.hitTest(event)
      const hit = results.find((r) => ['contracten', 'contracten-punten'].includes(r.graphic?.layer?.id))
      onSelectRef.current(hit ? hit.graphic.attributes.ObjectID : null)
    })

    // Knop "Contract bewerken" in de popup
    const actionHandle = reactiveUtils.on(
      () => view.popup,
      'trigger-action',
      (event) => {
        const id = view.popup?.selectedFeature?.attributes?.ObjectID
        if (event.action.id === EDIT_ACTION_ID && id != null) onEditRef.current?.(id)
      }
    )

    return () => {
      actionHandle.remove()
      view.destroy()
      viewRef.current = null
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current
    const graphics = toGraphics(features)
    if (!view || graphics.length === 0) return

    const layer = new FeatureLayer({
      id: 'contracten',
      title: 'Contracten',
      source: graphics,
      objectIdField: 'ObjectID',
      fields: contractFields,
      geometryType: 'polygon',
      spatialReference: { wkid: 4326 },
      renderer: statusRenderer,
      // Actieve contracten bovenop: een perceel dat (deels) nog verhuurd is, is niet vrij
      orderBy: [{ field: 'volgorde', order: 'descending' }],
      labelingInfo: contractLabels,
      popupTemplate: contractPopup,
    })
    // Stippen voor het overzicht (alleen ver uitgezoomd), boven de gebieden
    const points = new FeatureLayer({
      id: 'contracten-punten',
      title: 'Contracten (overzicht)',
      source: toPointGraphics(graphics),
      objectIdField: 'ObjectID',
      fields: contractFields,
      geometryType: 'point',
      spatialReference: { wkid: 4326 },
      renderer: pointRenderer,
      orderBy: [{ field: 'volgorde', order: 'ascending' }],
      maxScale: OVERZICHT_SCHAAL,
      popupTemplate: contractPopup,
      legendEnabled: false,
    })
    view.map.addMany([layer, points])
    layerRef.current = layer
    pointsRef.current = points

    let cancelled = false
    view
      .whenLayerView(layer)
      .then((lv) => {
        if (cancelled) return
        setLayerView(lv)
        // Alleen bij de eerste keer alles in beeld; na opslaan blijft de kaart staan
        if (fittedRef.current) return
        fittedRef.current = true
        view.goTo(graphics, { duration: 800 }).catch(() => {})
      })
      .catch(() => {}) // laag of kaart is al opgeruimd (AbortError)

    return () => {
      cancelled = true
      setLayerView(null)
      layerRef.current = null
      pointsRef.current = null
      view.map?.removeMany([layer, points])
      layer.destroy()
      points.destroy()
    }
  }, [features])

  useEffect(() => {
    if (!layerView || !layerRef.current) return
    const ids = [...visibleIds]
    const expr = ids.length ? `ObjectID IN (${ids.join(',')})` : '1=0'
    layerRef.current.definitionExpression = expr
    if (pointsRef.current) pointsRef.current.definitionExpression = expr
  }, [layerView, visibleIds])

  // Na een klik in de legenda: inzoomen op de gebieden die nu zichtbaar zijn
  const visibleRef = useRef(visibleIds)
  visibleRef.current = visibleIds
  useEffect(() => {
    if (!zoomRequest || !layerRef.current || !viewRef.current) return
    const t = setTimeout(() => {
      const shown = layerRef.current?.source?.filter((g) => visibleRef.current.has(g.attributes.ObjectID)).toArray() ?? []
      if (shown.length) viewRef.current?.goTo(shown, { duration: 700 }).catch(() => {})
    }, 50)
    return () => clearTimeout(t)
  }, [zoomRequest])

  useEffect(() => {
    if (!layerView) return
    if (selectedId == null) {
      viewRef.current?.closePopup()
      return
    }
    const handle = layerView.highlight(selectedId)
    layerRef.current
      ?.queryFeatures({ objectIds: [selectedId], returnGeometry: true })
      .then(({ features: hits }) => {
        if (hits.length) viewRef.current?.goTo(hits[0].geometry.extent.clone().expand(1.6), { duration: 600 }).catch(() => {})
      })
      .catch(() => {}) // laag is al opgeruimd (AbortError)
    return () => handle.remove()
  }, [layerView, selectedId])

  useEffect(() => {
    for (const layer of cadastreRef.current ?? []) layer.visible = showCadastre
  }, [showCadastre])

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div className="absolute bottom-6 left-3 bg-white/95 rounded-lg border border-gray-200 shadow-sm px-3 py-2 text-xs space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Legenda · klik om te filteren</p>
        {Object.entries(KAART_STATUS).map(([key, s]) => {
          const actief = legend?.active === key || (legend?.active === 'verlopen' && (key === 'beschikbaar' || key === 'gereserveerd'))
          const gedimd = legend && legend.active !== 'all' && !actief
          return (
            <button
              key={key}
              type="button"
              onClick={() => legend?.onPick(key)}
              disabled={!legend}
              title={actief ? 'Klik om weer alles te tonen' : `Toon alleen: ${s.label.toLowerCase()}`}
              className={`w-full flex items-center gap-2 px-1.5 py-0.5 -mx-1.5 rounded text-left ${actief ? 'bg-gray-100 ring-1 ring-gray-300' : 'hover:bg-gray-50'} ${gedimd ? 'opacity-45' : ''}`}
            >
              <span className="w-3 h-3 rounded-sm border-2 shrink-0" style={{ borderColor: s.color, backgroundColor: `${s.color}73` }} />
              <span className="text-gray-700 flex-1">{s.label}</span>
              {legend && <span className="tabular-nums text-gray-400">{legend.counts[key] ?? 0}</span>}
            </button>
          )
        })}
        {legend && legend.active !== 'all' && (
          <button type="button" onClick={() => legend.onPick(legend.active)} className="text-blue-600 hover:underline">
            Alles tonen
          </button>
        )}
        <label className="flex items-center gap-2 pt-1.5 border-t border-gray-100 cursor-pointer">
          <input type="checkbox" checked={showCadastre} onChange={(e) => setShowCadastre(e.target.checked)} />
          <span className="text-gray-700">Kadastrale kaart <span className="text-gray-400">(vanaf 1:6.000)</span></span>
        </label>
      </div>
    </div>
  )
}
