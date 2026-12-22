import React from 'react';

export default function ChannelBreakdown({ channels = [], topSources = [], t }) {
  const channelLabel = {
    news: t.newsChannel,
    social: t.socialChannel,
    forum: t.forumChannel,
  };

  return (
    <section className="panel" aria-label={t.channelsTitle}>
      <div className="panel-header" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h2 className="panel-title">{t.channelsTitle}</h2>
          <p className="panel-subtitle">{t.channelsSubtitle}</p>
        </div>
      </div>

      <div className="channel-list">
        {channels.map((ch) => {
          const total = ch.total || 0;
          const posP = total > 0 ? (ch.positive / total) * 100 : 0;
          const neuP = total > 0 ? (ch.neutral / total) * 100 : 0;
          const negP = total > 0 ? (ch.negative / total) * 100 : 0;
          return (
            <div key={ch.channel} className="channel-row">
              <div className="channel-row-top">
                <span className="channel-name">
                  {channelLabel[ch.channel] || ch.channel}
                </span>
                <span className="mono" style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)' }}>
                  {total} ({ch.positive}+ / {ch.neutral}· / {ch.negative}-)
                </span>
              </div>
              <div className="split-bar">
                <div className="split-pos" style={{ width: `${posP}%` }} />
                <div className="split-neu" style={{ width: `${neuP}%` }} />
                <div className="split-neg" style={{ width: `${negP}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {topSources.length > 0 && (
        <div className="table-scroll">
          <table className="sources-table">
            <thead>
              <tr>
                <th>{t.sourceCol}</th>
                <th>{t.countCol}</th>
                <th>{t.sentCol}</th>
              </tr>
            </thead>
            <tbody>
              {topSources.slice(0, 7).map((src) => {
                const cls =
                  src.netSentiment >= 15
                    ? 'positive'
                    : src.netSentiment <= -15
                      ? 'negative'
                      : 'neutral';
                const sign = src.netSentiment > 0 ? '+' : '';
                return (
                  <tr key={src.name}>
                    <td>
                      <span style={{ fontWeight: 600 }}>{src.name}</span>
                    </td>
                    <td className="mono">{src.total}</td>
                    <td>
                      <span className={`sentiment-pill ${cls} mono`}>
                        <span className="num-bidi">
                          {sign}
                          {src.netSentiment}
                        </span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
