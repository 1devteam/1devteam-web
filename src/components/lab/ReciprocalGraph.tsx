import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RotateCcw, Network } from 'lucide-react'

const nodes = [
  {id:'interpret',label:'Language',xyz:[-138,-35,30],color:'#67e8f9',produces:'A structured request and reconstructed expression.',consumes:'Meaning, context and corrections from the shared representation.'},
  {id:'structure',label:'Reconstruction',xyz:[0,0,0],color:'#bef264',produces:'A coherent representation of the requested behavior.',consumes:'Language, evidence, restrictions and verified outcomes; reconciles contradictions.'},
  {id:'evidence',label:'Evidence',xyz:[-94,105,-86],color:'#c4b5fd',produces:'Verified observations, relationships and provenance.',consumes:'Requests for evidence, new observations and withdrawals.'},
  {id:'constraints',label:'Constraints',xyz:[84,-100,-50],color:'#f9a8d4',produces:'Applicable restrictions, conflicts and holds.',consumes:'Proposed scope, actions and discovered relationships.'},
  {id:'execution',label:'Execution',xyz:[143,54,70],color:'#67e8f9',produces:'Actual results, receipts and failures for reconsideration.',consumes:'Resolved scope and independently authorized work.'},
] as const
type NodeId = typeof nodes[number]['id']
const initial={yaw:.27,pitch:-.16}
const control='inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#526487] bg-[#15223d] text-slate-100 hover:bg-[#273955] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300'

function project(xyz:readonly number[],yaw:number,pitch:number) {
  const [x,y,z]=xyz
  const xx=x*Math.cos(yaw)+z*Math.sin(yaw)
  const zz=-x*Math.sin(yaw)+z*Math.cos(yaw)
  const yy=y*Math.cos(pitch)-zz*Math.sin(pitch)
  const depth=y*Math.sin(pitch)+zz*Math.cos(pitch)
  const scale=430/(430-depth)
  return {x:220+xx*scale,y:153+yy*scale,depth,scale}
}

export function ReciprocalGraph() {
  const [rotation,setRotation]=useState(initial)
  const [selected,setSelected]=useState<NodeId>('structure')
  const drag=useRef<{x:number;y:number;yaw:number;pitch:number;node:NodeId|null;moved:boolean}|null>(null)
  const points=nodes.map(n=>({...n,...project(n.xyz,rotation.yaw,rotation.pitch)}))
  const hub=points.find(n=>n.id==='structure')!
  const current=nodes.find(n=>n.id===selected)!
  function rotate(yaw:number,pitch:number) {setRotation(r=>({yaw:r.yaw+yaw,pitch:Math.max(-1.3,Math.min(1.3,r.pitch+pitch))}))}
  function start(e:PointerEvent<SVGSVGElement>) {
    if(e.button!==0)return
    const node=(e.target as Element).closest('[data-mechanism]')?.getAttribute('data-mechanism') as NodeId|null
    drag.current={x:e.clientX,y:e.clientY,...rotation,node,moved:false}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    const d=drag.current
    if(!d)return
    const dx=e.clientX-d.x,dy=e.clientY-d.y
    if(Math.abs(dx)+Math.abs(dy)>4)d.moved=true
    if(d.moved)setRotation({yaw:d.yaw+dx*.012,pitch:Math.max(-1.3,Math.min(1.3,d.pitch-dy*.012))})
  }
  function end(e:PointerEvent<SVGSVGElement>) {
    const d=drag.current;drag.current=null
    if(d&&!d.moved&&d.node)setSelected(d.node)
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
  }
  return <figure className="min-w-0 rounded-2xl border border-[#344466] bg-[#101932] p-3 shadow-2xl shadow-violet-950/20 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#344466] pb-3">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-lime-200"><Network className="h-4 w-4" aria-hidden/> Reciprocal architecture</p>
      <span className="text-xs text-slate-300">Illustrative 3D model</span>
    </div>
    <div className="relative mt-2 rounded-xl border border-[#344466] bg-[#0a1228]">
      <svg aria-hidden="true" data-testid="reciprocal-graph" viewBox="0 0 440 300" className="block w-full cursor-grab touch-none select-none active:cursor-grabbing" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
        <defs>
          <pattern id="reciprocal-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#485e83"/></pattern>
          <marker id="reciprocal-out" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#bef264"/></marker>
          <marker id="reciprocal-in" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#67e8f9"/></marker>
        </defs>
        <rect width="440" height="300" rx="12" fill="url(#reciprocal-grid)"/>
        <g fill="none" stroke="#31446c" strokeWidth="1"><ellipse cx="220" cy="153" rx="170" ry="115" transform="rotate(-15 220 153)"/><ellipse cx="220" cy="153" rx="160" ry="82" transform="rotate(35 220 153)"/></g>
        {points.filter(n=>n.id!=='structure').map(n=>{
          const dx=n.x-hub.x,dy=n.y-hub.y,length=Math.max(1,Math.hypot(dx,dy)),ux=dx/length,uy=dy/length,ox=-uy*4,oy=ux*4
          const a=21*hub.scale,b=15*n.scale,active=selected==='structure'||selected===n.id
          return <g key={n.id} opacity={active ? .95 : .35} fill="none" strokeWidth="1.7">
            <line x1={hub.x+ux*a+ox} y1={hub.y+uy*a+oy} x2={n.x-ux*b+ox} y2={n.y-uy*b+oy} stroke="#bef264" markerEnd="url(#reciprocal-out)"/>
            <line x1={n.x-ux*b-ox} y1={n.y-uy*b-oy} x2={hub.x+ux*a-ox} y2={hub.y+uy*a-oy} stroke="#67e8f9" markerEnd="url(#reciprocal-in)"/>
          </g>
        })}
        {[...points].sort((a,b)=>a.depth-b.depth).map(n=><g key={n.id} data-mechanism={n.id} className="cursor-pointer" transform={`translate(${n.x} ${n.y})`}>
          <circle r={n.scale*(n.id==='structure'?23:17)} fill="#101c35" stroke={n.color} strokeWidth={selected===n.id?2.7:1.2}/>
          <circle r={n.scale*7} fill={n.color}/>
          <text x={0} y={-n.scale*22-5} textAnchor="middle" fill={n.color} fontWeight="600" fontSize={Math.max(10,12*n.scale)} stroke="#0a1228" strokeWidth="3" paintOrder="stroke">{n.label}</text>
        </g>)}
      </svg>
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-slate-300">Drag to rotate · tap a node</p>
      <div className="flex gap-1" role="group" aria-label="Graph rotation">
        <button className={control} type="button" onClick={()=>rotate(-.28,0)} aria-label="Rotate graph left"><ChevronLeft className="h-4 w-4" aria-hidden/></button>
        <button className={control} type="button" onClick={()=>rotate(.28,0)} aria-label="Rotate graph right"><ChevronRight className="h-4 w-4" aria-hidden/></button>
        <button className={control} type="button" onClick={()=>rotate(0,.22)} aria-label="Tilt graph up"><ChevronUp className="h-4 w-4" aria-hidden/></button>
        <button className={control} type="button" onClick={()=>rotate(0,-.22)} aria-label="Tilt graph down"><ChevronDown className="h-4 w-4" aria-hidden/></button>
        <button className={control} type="button" onClick={()=>setRotation(initial)} aria-label="Reset graph view"><RotateCcw className="h-4 w-4" aria-hidden/></button>
      </div>
    </div>
    <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Inspect a mechanism">
      {nodes.map(n=><button key={n.id} type="button" aria-pressed={selected===n.id} className={'min-h-11 rounded-md border px-2 text-xs font-semibold '+(selected===n.id?'border-lime-300 bg-lime-300 text-[#102008]':'border-[#526487] text-slate-200 hover:bg-[#263253]')} onClick={()=>setSelected(n.id)}>{n.label}</button>)}
    </div>
    <div className="mt-3 rounded-lg border border-[#344466] bg-[#0a1228] p-3 text-xs leading-relaxed" aria-live="polite">
      <p className="font-semibold text-lime-200">{current.label}</p>
      <p className="mt-1 text-slate-200"><strong className="text-lime-200">Produces:</strong> {current.produces}</p>
      <p className="mt-1 text-slate-200"><strong className="text-cyan-200">Consumes:</strong> {current.consumes}</p>
    </div>
    <figcaption className="mt-3 text-xs leading-relaxed text-slate-300">Conceptual example, not live telemetry. Lime arrows represent produced information; cyan arrows represent information returned for reconstruction. Each mechanism has a defined role on both sides.</figcaption>
  </figure>
}
