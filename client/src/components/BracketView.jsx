export default function BracketView({ rounds }) {
  if (!rounds?.length) {
    return <p className="text-dim text-sm">Run the tournament simulator to populate the bracket.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-5 min-w-max pb-2">
        {rounds.map((round, ri) => (
          <div key={ri} className="flex flex-col gap-3 min-w-[220px]">
            <div className="label">{round.name}</div>
            {round.matches.map((m, mi) => {
              const aWin = (m.scoreA || 0) > (m.scoreB || 0);
              const bWin = (m.scoreB || 0) > (m.scoreA || 0);
              return (
                <div key={mi} className="surface-2 rounded-lg p-2.5">
                  <Row name={m.teamA} score={m.scoreA} win={aWin} />
                  <div className="hairline my-1.5" />
                  <Row name={m.teamB} score={m.scoreB} win={bWin} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ name, score, win }) {
  return (
    <div className={`flex justify-between items-center ${win ? 'text-accent font-semibold' : 'text-dim'}`}>
      <span className="text-sm truncate">{name || '—'}</span>
      <span className="text-sm font-semibold ml-2">{score ?? '–'}</span>
    </div>
  );
}
