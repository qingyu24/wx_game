// Short synth voices, with one reusable noise buffer. Start on a player gesture.
export function soundscape() {
  let ctx, noise, master;
  function enable() {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        noise = ctx.createBuffer(
          1,
          Math.ceil(ctx.sampleRate * 0.5),
          ctx.sampleRate,
        );
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++)
          samples[i] = Math.random() * 2 - 1;
        master = ctx.createGain();
        master.gain.value = 0.52;
        master.connect(ctx.destination);
      }
      void ctx.resume().catch(() => {});
    } catch {}
  }
  function tone(a, b, duration, level, type = "sine", delay = 0) {
    const start = ctx.currentTime + delay,
      g = ctx.createGain();
    let osc, track;
    if (type === "noise") {
      osc = ctx.createBufferSource();
      osc.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.9;
      osc.connect(filter);
      filter.connect(g);
      track = filter.frequency;
    } else {
      osc = ctx.createOscillator();
      osc.type = type;
      osc.connect(g);
      track = osc.frequency;
    }
    track.setValueAtTime(a, start);
    track.exponentialRampToValueAtTime(b, start + duration);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(level, start + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    g.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.01);
  }
  return {
    enable,
    close: () => ctx?.close(),
    play(kind, heavy) {
      if (!ctx || ctx.state !== "running") return;
      if (kind === "slash" || kind === "roll")
        tone(450, 4800, 0.32, 0.43, "noise");
      if (
        kind === "hit" ||
        kind === "hurt" ||
        kind === "strike" ||
        kind === "break"
      ) {
        tone(heavy ? 155 : 236, 40, heavy ? 0.39 : 0.22, 0.68, "triangle");
        tone(2900, 140, 0.18, 0.62, "noise");
        if (kind === "hit") tone(heavy ? 867 : 1180, 645, 0.31, 0.137, "sine");
      }
      if (kind === "arc" || kind === "storm") {
        tone(7000, 270, 0.21, 0.32, "noise");
        tone(1300, 64, 0.23, 0.105, "sawtooth");
        if (kind === "storm") tone(94, 31, 0.52, 0.61, "triangle");
      }
      if (kind === "wing" || kind === "surge") {
        tone(587, 1174, 0.26, 0.127, "sine");
        tone(heavy ? 1318 : 880, 1174, 0.39, 0.086, "triangle", 0.06);
      }
      if (kind === "alarm") tone(120, 260, 0.49, 0.105, "triangle");
      if (
        [
          "burst",
          "wave",
          "rage",
          "fire",
          "perfect",
          "break",
          "save",
          "arrive",
          "won",
          "choose",
          "lost",
        ].includes(kind)
      ) {
        tone(145, 46, 0.74, 0.53);
        tone(150, 1400, 0.47, 0.21, "noise");
        const chord =
          kind === "lost" ? [440, 370, 277] : [587, 880, 1174, 1318];
        chord.forEach((n, i) =>
          tone(n, n * 0.998, 1.22, 0.15, "sine", 0.086 * i),
        );
      }
    },
  };
}
