export const tgseViews = [
  {id:'dashboard',label:'Overview'},
  {id:'tgse-projects',label:'Projects'},
  {id:'tgse-runs',label:'Simulation runs'},
  {id:'tgse-graft',label:'Structural evidence'},
  {id:'workbench',label:'Qualification workbench'},
  {id:'tgse-method',label:'Engineering method'},
  {id:'managed',label:'Managed services'},
] as const
export type TgseView = typeof tgseViews[number]['id']
export function tgseView(hash:string):TgseView {
  const id=hash.replace(/^#/,'')
  return tgseViews.find(view=>view.id===id)?.id??'dashboard'
}
