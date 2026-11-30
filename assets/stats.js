(() => {
  const dataEl = document.getElementById("stats-data");
  const app = document.getElementById("stats-app");
  if (!dataEl || !app) return;
  const data = JSON.parse(dataEl.textContent);

  async function sha256Hex(text) {
    const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function pct(n, d) {
    return d ? `${Math.round((n / d) * 100)}%` : "0%";
  }

  // Ordinal ramp, one hue (blue), light -> dark as score 0 (unknown) -> 4 (mastered).
  // Steps 300/400/500/600/700 of the documented sequential ramp, validated against
  // the .bar-track surface (--soft #e7f3ef): contrast, monotone L, and step gaps all pass.
  const SCORE_COLORS = ["#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"];
  const NULL_COLOR = "rgba(101, 115, 109, 0.32)";

  function renderStatTiles(tiles) {
    const grid = document.createElement("div");
    grid.className = "stat-tiles";
    tiles.forEach(({ label, value }) => {
      const tile = document.createElement("div");
      tile.className = "stat-tile";
      const labelEl = document.createElement("div");
      labelEl.className = "stat-tile-label";
      labelEl.textContent = label;
      const valueEl = document.createElement("div");
      valueEl.className = "stat-tile-value";
      valueEl.textContent = value;
      tile.append(labelEl, valueEl);
      grid.appendChild(tile);
    });
    return grid;
  }

  // rows: [{ label, count, pct, color }] - pct is 0-100, already computed by the caller.
  function renderBarChart(rows) {
    const chart = document.createElement("div");
    chart.className = "bar-chart";
    rows.forEach(({ label, count, pct: percent, color }) => {
      const row = document.createElement("div");
      row.className = "bar-row";

      const rowLabel = document.createElement("div");
      rowLabel.className = "bar-row-label";
      rowLabel.textContent = label;

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = `${Math.max(percent, percent > 0 ? 1.5 : 0)}%`;
      fill.style.background = color;
      track.appendChild(fill);

      const value = document.createElement("div");
      value.className = "bar-row-value";
      value.textContent = `${count} (${Math.round(percent)}%)`;

      row.append(rowLabel, track, value);
      chart.appendChild(row);
    });
    return chart;
  }

  // points: [{ label, count, isCurrent }] - a column chart for a short, discrete
  // time series (months). Bar height is relative to the max count shown.
  function renderColumnChart(points) {
    const chart = document.createElement("div");
    chart.className = "column-chart";
    const max = Math.max(1, ...points.map((p) => p.count));
    points.forEach(({ label, count, isCurrent }) => {
      const column = document.createElement("div");
      column.className = isCurrent ? "column is-current" : "column";
      const value = document.createElement("div");
      value.className = "column-value";
      value.textContent = `${count}`;
      const bar = document.createElement("div");
      bar.className = "column-bar";
      bar.style.height = `${Math.max((count / max) * 100, count > 0 ? 3 : 1)}%`;
      const colLabel = document.createElement("div");
      colLabel.className = "column-label";
      colLabel.textContent = label;
      column.append(value, bar, colLabel);
      chart.appendChild(column);
    });
    return chart;
  }

  function renderTable(headers, rows) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    headers.forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      row.forEach((cell) => {
        const td = document.createElement("td");
        td.textContent = cell;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function section(heading, note) {
    const box = document.createElement("section");
    box.className = "review-section";
    const h2 = document.createElement("h2");
    h2.textContent = heading;
    box.appendChild(h2);
    if (note) {
      const p = document.createElement("p");
      p.className = "review-note";
      p.textContent = note;
      box.appendChild(p);
    }
    return box;
  }

  function buildApp() {
    app.textContent = "";

    const updated = document.createElement("p");
    updated.className = "review-note";
    updated.textContent = `更新日時: ${data.updated}`;
    app.appendChild(updated);

    const overview = section("概要");
    overview.appendChild(renderStatTiles([
      { label: "総項目数", value: data.total },
      { label: "優先度高", value: data.highPriority },
      { label: "未学習", value: data.neverStudied },
      { label: "14日以上未学習", value: data.stale14 },
    ]));
    app.appendChild(overview);

    const activity = section(
      "学習回数",
      "月ごとの学習回数(今月をハイライト)",
    );
    const lastIndex = data.monthlyActivity.length - 1;
    activity.appendChild(renderColumnChart(
      data.monthlyActivity.map((row, index) => ({
        label: `${parseInt(row.month.split("-")[1], 10)}月`,
        count: row.count,
        isCurrent: index === lastIndex,
      })),
    ));
    activity.appendChild(renderTable(
      ["月", "件数"],
      data.monthlyActivity.map((row) => [row.month, row.count]),
    ));
    app.appendChild(activity);

    const receptive = section(
      "Receptive Score",
      `recorded: ${data.receptiveTotal}/${data.total}`,
    );
    receptive.appendChild(renderBarChart([
      {
        label: "Unrated",
        count: data.receptiveNull,
        pct: data.total ? (data.receptiveNull / data.total) * 100 : 0,
        color: NULL_COLOR,
      },
      ...data.receptive.map((row) => ({
        label: `${row.score}`,
        count: row.count,
        pct: data.total ? (row.count / data.total) * 100 : 0,
        color: SCORE_COLORS[row.score],
      })),
    ]));
    receptive.appendChild(renderTable(
      ["Score", "Count", "%"],
      [
        ["Unrated", data.receptiveNull, pct(data.receptiveNull, data.total)],
        ...data.receptive.map((row) => [row.score, row.count, pct(row.count, data.receptiveTotal)]),
      ],
    ));
    app.appendChild(receptive);

    const productive = section(
      "Productive Score",
      `recorded: ${data.productiveTotal}/${data.total}`,
    );
    productive.appendChild(renderBarChart([
      {
        label: "Unrated",
        count: data.productiveNull,
        pct: data.total ? (data.productiveNull / data.total) * 100 : 0,
        color: NULL_COLOR,
      },
      ...data.productive.map((row) => ({
        label: `${row.score}`,
        count: row.count,
        pct: data.total ? (row.count / data.total) * 100 : 0,
        color: SCORE_COLORS[row.score],
      })),
    ]));
    productive.appendChild(renderTable(
      ["Score", "Count", "%"],
      [
        ["Unrated", data.productiveNull, pct(data.productiveNull, data.total)],
        ...data.productive.map((row) => [row.score, row.count, pct(row.count, data.productiveTotal)]),
      ],
    ));
    app.appendChild(productive);
  }

  // --- Optional password gate (hash embedded; plaintext stays in local .env) ---
  const unlockKey = data.passwordHash ? `englishStudyStatsUnlocked:${data.passwordHash}` : null;

  function renderLock() {
    const box = document.createElement("section");
    box.className = "review-section";
    const heading = document.createElement("h2");
    heading.textContent = "🔒 パスワード";
    const note = document.createElement("p");
    note.className = "review-note";
    note.textContent = "この統計ページはパスワードで保護されています。パスワードを入力してください。";
    const input = document.createElement("input");
    input.type = "password";
    input.className = "review-text-input";
    input.placeholder = "パスワード";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "review-primary";
    button.textContent = "ロック解除";
    const message = document.createElement("div");
    message.className = "review-status";

    const unlock = () => {
      try { sessionStorage.setItem(unlockKey, "1"); } catch (error) { /* ignore */ }
      app.textContent = "";
      buildApp();
    };
    const attempt = async () => {
      try {
        const hex = await sha256Hex((data.passwordSalt || "") + input.value);
        if (hex === data.passwordHash) unlock();
        else message.textContent = "パスワードが違います。";
      } catch (error) {
        message.textContent = "この環境では解錠できません(HTTPSで開いてください)。";
      }
    };
    button.addEventListener("click", attempt);
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") attempt(); });
    box.append(heading, note, input, button, message);
    app.appendChild(box);
    input.focus();
  }

  if (data.passwordHash && window.crypto && window.crypto.subtle) {
    if (sessionStorage.getItem(unlockKey) === "1") buildApp();
    else renderLock();
  } else {
    buildApp();
  }
})();
