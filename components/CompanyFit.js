export default function CompanyFit({fit}){
  if(!fit)return null;
  return <section className="internal-fit"><h4>예산·참가자격 검토</h4><div className="internal-fit-head"><strong>{fit.decision}</strong><span>{fit.budget.label}</span><span>확인 점수 {fit.knownScore}/{fit.knownMaximum} · 미산정 {fit.pending}점</span></div><p>{fit.budget.position} · {fit.budgetBasis}</p><ul>{fit.dimensions.map(row=><li key={row.id}><b>{({business:'업무 적합도',budget:'예산 구간',qualification:'참가자격'})[row.id]}</b><span>{row.score===null?'확인 필요':`${row.score}/${row.maximum}점`}</span><span>{row.reason}</span></li>)}</ul><small>{fit.basis}</small></section>;
}
