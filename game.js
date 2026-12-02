(() => {
  "use strict";

  const tg = window.Telegram?.WebApp;
  const BOT_APP_URL = "https://t.me/TapZoneArcadeBot/rummyroyale";
  const MORE_GAMES_URL = "https://t.me/TapZoneArcadeBot/arcade";
  const CHIPS_STORAGE_KEY = "rummy_royale_arcade_chips_v1";
  const SUITS = ["S", "H", "D", "C"];
  const SUIT_SYMBOLS = { S: "♠", H: "♥", D: "♦", C: "♣", JOKER: "🃏" };
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const RANK_VALUES = { A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13 };
  const BOT_NAMES = ["Royal Ace", "Duchess Maya", "Baron Vikram", "Countess Aria"];

  // Telegram Mini App & Monetag Setup
  try {
    tg?.ready?.();
    tg?.expand?.();
    tg?.setHeaderColor?.("#0a3b28");
    tg?.setBackgroundColor?.("#0a3b28");
  } catch (_) {}

  try {
    if (typeof window.show_12401858 === "function") {
      window.show_12401858({
        type: "inApp",
        inAppSettings: {
          frequency: 2,
          capping: 0.1,
          interval: 30,
          timeout: 5,
          everyPage: false,
        },
      });
    }
  } catch (_) {}

  function showRewardedAd(onSuccess) {
    if (typeof window.show_12401858 === "function") {
      try {
        const res = window.show_12401858();
        if (res && typeof res.then === "function") {
          res
            .then(() => onSuccess())
            .catch(() => {
              try {
                const popRes = window.show_12401858("pop");
                if (popRes && typeof popRes.then === "function") {
                  popRes.then(() => onSuccess()).catch(() => onSuccess());
                } else {
                  onSuccess();
                }
              } catch (_) {
                onSuccess();
              }
            });
          return;
        }
      } catch (_) {}
    }
    onSuccess();
  }

  // Audio Engine (Web Audio API Lounge BGM + Card SFX)
  const audio = {
    ctx: null,
    musicOn: true,
    sfxOn: true,
    bgmTimer: null,
    step: 0,
    ensureCtx() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    startBgm() {
      if (!this.musicOn || this.bgmTimer) return;
      // Royal Jazz/Lounge Piano Voicings (Dm9 -> G13 -> Cmaj9 -> A7) + Warm Bass
      const progression = [
        { bass: 146.83, chord: [261.63, 329.63, 349.23, 440.0] },
        { bass: 98.0, chord: [246.94, 329.63, 349.23, 440.0] },
        { bass: 130.81, chord: [246.94, 293.66, 329.63, 392.0] },
        { bass: 110.0, chord: [220.0, 277.18, 329.63, 392.0] },
      ];
      this.bgmTimer = setInterval(() => {
        if (!this.musicOn) return;
        const ctx = this.ensureCtx();
        if (!ctx || ctx.state !== "running") return;
        const now = ctx.currentTime;
        const bar = progression[this.step % progression.length];
        this.step += 1;

        // Warm Walking Bass
        [0, 0.95].forEach((offset, bIdx) => {
          const bassOsc = ctx.createOscillator();
          const bassGain = ctx.createGain();
          bassOsc.type = "sine";
          bassOsc.frequency.setValueAtTime(bIdx === 0 ? bar.bass : bar.bass * 1.498, now + offset);
          bassGain.gain.setValueAtTime(0.0001, now + offset);
          bassGain.gain.exponentialRampToValueAtTime(0.04, now + offset + 0.08);
          bassGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.85);
          bassOsc.connect(bassGain);
          bassGain.connect(ctx.destination);
          bassOsc.start(now + offset);
          bassOsc.stop(now + offset + 0.9);
        });

        // Soft Lounge Piano Chords
        bar.chord.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = idx % 2 === 0 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.03);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.03);
          gain.gain.exponentialRampToValueAtTime(0.015, now + 0.14 + idx * 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.03);
          osc.stop(now + 1.9);
        });
      }, 1900);
    },
    stopBgm() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    },
    playTone(freq, dur = 0.08, type = "triangle", vol = 0.12) {
      if (!this.sfxOn) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },
    sfxSnap() {
      this.playTone(540, 0.045, "triangle", 0.1);
    },
    sfxDeal() {
      this.playTone(320, 0.06, "sine", 0.08);
      setTimeout(() => this.playTone(460, 0.05, "triangle", 0.07), 45);
    },
    sfxShuffle() {
      if (!this.sfxOn) return;
      for (let i = 0; i < 5; i++) {
        setTimeout(() => this.playTone(220 + i * 35, 0.035, "square", 0.04), i * 45);
      }
    },
    sfxWin() {
      if (!this.sfxOn) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        setTimeout(() => this.playTone(f, 0.22, "triangle", 0.14), i * 110);
      });
    },
    sfxError() {
      this.playTone(190, 0.16, "sawtooth", 0.08);
    },
  };

  // App State
  const state = {
    chips: loadChips(),
    playerName: getTelegramPlayerName(),
    onlineSeats: 2,
    mode: null, // 'online' | 'bot' | 'pass'
    peer: null,
    isHost: false,
    roomCode: "",
    connections: [],
    hostConn: null,
    localSeat: 0,
    waitingPlayers: [],
    match: null,
    selectedIds: [],
    hintCardId: null,
    hintUsedThisMatch: false,
    dealAnimPending: false,
    botTimer: null,
  };

  function loadChips() {
    try {
      const raw = localStorage.getItem(CHIPS_STORAGE_KEY);
      const val = Number(raw);
      if (Number.isFinite(val) && val >= 0) return Math.floor(val);
    } catch (_) {}
    return 5000;
  }

  function saveChips(val) {
    state.chips = Math.max(0, Math.floor(val));
    try {
      localStorage.setItem(CHIPS_STORAGE_KEY, String(state.chips));
    } catch (_) {}
    renderHeader();
  }

  function getTelegramPlayerName() {
    const u = tg?.initDataUnsafe?.user;
    if (u?.first_name) return u.first_name.slice(0, 18);
    if (u?.username) return `@${u.username}`.slice(0, 18);
    return "Royal Player";
  }

  // DOM Elements
  const el = {
    playerName: document.getElementById("player-profile-name"),
    chipBalance: document.getElementById("chip-balance"),
    modePill: document.getElementById("mode-pill"),
    btnMusic: document.getElementById("btn-music"),
    btnSound: document.getElementById("btn-sound"),
    btnRules: document.getElementById("btn-rules"),
    btnHome: document.getElementById("btn-home"),
    clubEqualizer: document.getElementById("club-equalizer"),
    lobbyScreen: document.getElementById("lobby-screen"),
    waitingScreen: document.getElementById("waiting-screen"),
    gameScreen: document.getElementById("game-screen"),
    btnFreeChips: document.getElementById("btn-free-chips"),
    onlineSeatsGroup: document.getElementById("online-seats-group"),
    btnCreateRoom: document.getElementById("btn-create-room"),
    inputRoomCode: document.getElementById("input-room-code"),
    btnJoinRoom: document.getElementById("btn-join-room"),
    btnPassPlay: document.getElementById("btn-pass-play"),
    btnChallengeLobby: document.getElementById("btn-challenge-lobby"),
    btnMoreGamesLobby: document.getElementById("btn-more-games-lobby"),
    waitingRoleBadge: document.getElementById("waiting-role-badge"),
    waitingRoomCode: document.getElementById("waiting-room-code"),
    waitingStatus: document.getElementById("waiting-status"),
    waitingPlayers: document.getElementById("waiting-players"),
    btnCopyLink: document.getElementById("btn-copy-link"),
    btnShareRoom: document.getElementById("btn-share-room"),
    btnStartOnline: document.getElementById("btn-start-online"),
    btnLeaveRoom: document.getElementById("btn-leave-room"),
    opponentsHud: document.getElementById("opponents-hud"),
    playerSeatBadge: document.getElementById("player-seat-badge"),
    turnText: document.getElementById("turn-text"),
    turnDot: document.getElementById("turn-dot"),
    btnSmartHint: document.getElementById("btn-smart-hint"),
    btnDrop: document.getElementById("btn-drop"),
    wildJokerSlot: document.getElementById("wild-joker-slot"),
    closedDeckBtn: document.getElementById("closed-deck-btn"),
    deckCountBadge: document.getElementById("deck-count-badge"),
    openPileBtn: document.getElementById("open-pile-btn"),
    openPileCard: document.getElementById("open-pile-card"),
    tablePotLabel: document.getElementById("table-pot-label"),
    discardCountLabel: document.getElementById("discard-count-label"),
    metricPure: document.getElementById("metric-pure"),
    metricSeq: document.getElementById("metric-seq"),
    metricPts: document.getElementById("metric-pts"),
    handGroups: document.getElementById("hand-groups"),
    btnAutoSort: document.getElementById("btn-auto-sort"),
    btnGroup: document.getElementById("btn-group"),
    btnSwap: document.getElementById("btn-swap"),
    btnDiscard: document.getElementById("btn-discard"),
    btnDeclare: document.getElementById("btn-declare"),
    declareModal: document.getElementById("declare-modal"),
    declareSummaryText: document.getElementById("declare-summary-text"),
    declareGroupsPreview: document.getElementById("declare-groups-preview"),
    btnConfirmDeclare: document.getElementById("btn-confirm-declare"),
    btnCancelDeclare: document.getElementById("btn-cancel-declare"),
    privacyOverlay: document.getElementById("privacy-overlay"),
    privacyTitle: document.getElementById("privacy-title"),
    privacyDesc: document.getElementById("privacy-desc"),
    btnPrivacyReady: document.getElementById("btn-privacy-ready"),
    resultModal: document.getElementById("result-modal"),
    resultCrown: document.getElementById("result-crown"),
    resultTitle: document.getElementById("result-title"),
    resultSubtitle: document.getElementById("result-subtitle"),
    resultScoreboard: document.getElementById("result-scoreboard"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnResultLobby: document.getElementById("btn-result-lobby"),
    btnChallengeResult: document.getElementById("btn-challenge-result"),
    btnMoreGamesResult: document.getElementById("btn-more-games-result"),
    rulesModal: document.getElementById("rules-modal"),
    btnCloseRules: document.getElementById("btn-close-rules"),
    toastBanner: document.getElementById("toast-banner"),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toastBanner.textContent = msg;
    el.toastBanner.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toastBanner.classList.add("hidden"), 2600);
  }

  function haptic(type = "light") {
    try {
      tg?.HapticFeedback?.impactOccurred?.(type);
    } catch (_) {}
  }

  function openExternalTelegram(url) {
    if (typeof tg?.openTelegramLink === "function" && url.startsWith("https://t.me/")) {
      try {
        tg.openTelegramLink(url);
        return;
      } catch (_) {}
    }
    window.open(url, "_blank", "noopener");
  }

  function shareChallenge(roomCode = "") {
    const targetUrl = roomCode ? `${BOT_APP_URL}?startapp=${roomCode}` : BOT_APP_URL;
    const text = roomCode
      ? `Join my Rummy Royale table! Room Code: ${roomCode} 🃏👑`
      : "Play Rummy Royale — 13-Card Multiplayer on TapZone Arcade! 🃏👑";
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(targetUrl)}&text=${encodeURIComponent(text)}`;
    openExternalTelegram(shareUrl);
  }

  function renderHeader() {
    el.playerName.textContent = state.playerName;
    el.chipBalance.textContent = state.chips.toLocaleString();
    if (state.mode === "online") el.modePill.textContent = "LIVE P2P";
    else if (state.mode === "bot") el.modePill.textContent = "VS AI";
    else if (state.mode === "pass") el.modePill.textContent = "PASS & PLAY";
    else el.modePill.textContent = "FREE ARCADE";
  }

  function showScreen(name) {
    el.lobbyScreen.classList.toggle("hidden", name !== "lobby");
    el.waitingScreen.classList.toggle("hidden", name !== "waiting");
    el.gameScreen.classList.toggle("hidden", name !== "game");
    el.btnHome.classList.toggle("hidden", name === "lobby");
    renderHeader();
  }

  // ==================== RUMMY CARD & MELD ENGINE ====================
  function buildDoubleDeck() {
    const deck = [];
    let uid = 1;
    for (let d = 0; d < 2; d++) {
      for (const suit of SUITS) {
        for (const rank of RANKS) {
          deck.push({ id: `c_${uid++}`, suit, rank });
        }
      }
      deck.push({ id: `c_${uid++}`, suit: "JOKER", rank: "PJ" });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function isJokerCard(card, wildRank) {
    return card.suit === "JOKER" || card.rank === wildRank;
  }

  function cardPoints(card, wildRank) {
    if (isJokerCard(card, wildRank)) return 0;
    if (["A", "K", "Q", "J", "10"].includes(card.rank)) return 10;
    return Number(card.rank) || 0;
  }

  function checkSequenceWithAceMode(cards, wildRank, aceHigh, pureOnly) {
    const jokers = [];
    const naturals = [];
    for (const c of cards) {
      if (c.suit === "JOKER" || (!pureOnly && isJokerCard(c, wildRank))) {
        jokers.push(c);
      } else {
        naturals.push(c);
      }
    }
    if (pureOnly && jokers.length > 0) return false;
    if (naturals.length === 0) return false;
    const suit = naturals[0].suit;
    if (naturals.some((c) => c.suit !== suit)) return false;

    const vals = naturals.map((c) => (c.rank === "A" && aceHigh ? 14 : RANK_VALUES[c.rank]));
    const unique = new Set(vals);
    if (unique.size !== vals.length) return false;

    const sorted = [...vals].sort((a, b) => a - b);
    let gaps = 0;
    for (let i = 1; i < sorted.length; i++) {
      gaps += sorted[i] - sorted[i - 1] - 1;
    }
    return gaps <= jokers.length;
  }

  function evaluateMeld(cards, wildRank) {
    if (!cards || cards.length < 3) {
      return { type: "invalid", label: "Invalid", css: "invalid-meld", isPure: false, isSeq: false, isSet: false };
    }
    // Pure Sequence
    if (
      checkSequenceWithAceMode(cards, wildRank, false, true) ||
      checkSequenceWithAceMode(cards, wildRank, true, true)
    ) {
      return { type: "pure", label: "Pure Sequence", css: "valid-pure", isPure: true, isSeq: true, isSet: false };
    }
    // Impure Sequence
    if (
      checkSequenceWithAceMode(cards, wildRank, false, false) ||
      checkSequenceWithAceMode(cards, wildRank, true, false)
    ) {
      return { type: "impure", label: "Impure Sequence", css: "valid-impure", isPure: false, isSeq: true, isSet: false };
    }
    // Set (3 or 4 cards, same rank, distinct suits)
    if (cards.length <= 4) {
      const naturals = cards.filter((c) => !isJokerCard(c, wildRank));
      if (naturals.length > 0) {
        const targetRank = naturals[0].rank;
        const suits = new Set(naturals.map((c) => c.suit));
        if (naturals.every((c) => c.rank === targetRank) && suits.size === naturals.length) {
          return { type: "set", label: "Set", css: "valid-set", isPure: false, isSeq: false, isSet: true };
        }
      }
    }
    return { type: "invalid", label: "Invalid", css: "invalid-meld", isPure: false, isSeq: false, isSet: false };
  }

  function validateHandGroups(groups, wildRank) {
    const cleanGroups = groups.filter((g) => g.length > 0);
    const evaluated = cleanGroups.map((g) => ({ cards: g, meta: evaluateMeld(g, wildRank) }));
    const pureCount = evaluated.filter((e) => e.meta.isPure).length;
    const seqCount = evaluated.filter((e) => e.meta.isSeq).length;
    const invalidGroups = evaluated.filter((e) => e.meta.type === "invalid");
    const totalCards = cleanGroups.reduce((sum, g) => sum + g.length, 0);

    let rawPoints = 0;
    for (const item of evaluated) {
      const countsAsDeadwood =
        item.meta.type === "invalid" ||
        (pureCount === 0) ||
        (seqCount < 2 && !item.meta.isPure);
      if (countsAsDeadwood) {
        rawPoints += item.cards.reduce((s, c) => s + cardPoints(c, wildRank), 0);
      }
    }
    const points = Math.min(80, rawPoints);
    const isValidRummy = totalCards === 13 && pureCount >= 1 && seqCount >= 2 && invalidGroups.length === 0;

    return { evaluated, pureCount, seqCount, points, isValidRummy, totalCards };
  }

  function autoArrangeHand(cards, wildRank) {
    const pool = [...cards];
    const groups = [];

    // 1. Extract natural pure sequences per suit
    for (const suit of SUITS) {
      let changed = true;
      while (changed) {
        changed = false;
        const suitCards = pool
          .filter((c) => c.suit === suit)
          .sort((a, b) => RANK_VALUES[a.rank] - RANK_VALUES[b.rank]);
        if (suitCards.length < 3) break;
        // Deduplicate ranks for run detection
        const uniq = [];
        for (const c of suitCards) {
          if (!uniq.some((u) => u.rank === c.rank)) uniq.push(c);
        }
        for (let start = 0; start <= uniq.length - 3; start++) {
          const run = [uniq[start]];
          for (let k = start + 1; k < uniq.length; k++) {
            if (RANK_VALUES[uniq[k].rank] === RANK_VALUES[run[run.length - 1].rank] + 1) {
              run.push(uniq[k]);
            } else {
              break;
            }
          }
          if (run.length >= 3) {
            groups.push(run);
            for (const used of run) {
              const idx = pool.findIndex((p) => p.id === used.id);
              if (idx !== -1) pool.splice(idx, 1);
            }
            changed = true;
            break;
          }
        }
      }
    }

    // 2. Extract sets of 3-4 same rank
    for (const rank of RANKS) {
      const sameRank = pool.filter((c) => !isJokerCard(c, wildRank) && c.rank === rank);
      const uniqSuit = [];
      for (const c of sameRank) {
        if (!uniqSuit.some((u) => u.suit === c.suit)) uniqSuit.push(c);
      }
      if (uniqSuit.length >= 3) {
        const take = uniqSuit.slice(0, 4);
        groups.push(take);
        for (const used of take) {
          const idx = pool.findIndex((p) => p.id === used.id);
          if (idx !== -1) pool.splice(idx, 1);
        }
      }
    }

    // 3. Group remaining jokers together & remaining cards by suit
    const remJokers = pool.filter((c) => isJokerCard(c, wildRank));
    const remOthers = pool.filter((c) => !isJokerCard(c, wildRank));
    for (const suit of SUITS) {
      const sc = remOthers
        .filter((c) => c.suit === suit)
        .sort((a, b) => RANK_VALUES[a.rank] - RANK_VALUES[b.rank]);
      if (sc.length > 0) groups.push(sc);
    }
    if (remJokers.length > 0) groups.push(remJokers);
    return groups;
  }

  function findBestDiscard(cards, wildRank) {
    if (!cards.length) return null;
    let bestCard = cards[0];
    let bestScore = Infinity;
    for (const candidate of cards) {
      if (isJokerCard(candidate, wildRank) && cards.some((c) => !isJokerCard(c, wildRank))) {
        continue;
      }
      const remaining = cards.filter((c) => c.id !== candidate.id);
      const arranged = autoArrangeHand(remaining, wildRank);
      const check = validateHandGroups(arranged, wildRank);
      if (check.isValidRummy) return candidate;
      const score = check.points * 10 - check.pureCount * 25 - check.seqCount * 12;
      if (score < bestScore) {
        bestScore = score;
        bestCard = candidate;
      }
    }
    return bestCard;
  }

  // ==================== MATCH LIFECYCLE ====================
  function createMatchData(playersMeta, mode) {
    const deck = buildDoubleDeck();
    let indicator = deck.pop();
    const wildRank = indicator.suit === "JOKER" ? "A" : indicator.rank;

    const players = playersMeta.map((p, idx) => ({
      seat: idx,
      name: p.name,
      isBot: !!p.isBot,
      groups: [],
      dropped: false,
      dropPoints: 0,
      turnsTaken: 0,
    }));

    for (let c = 0; c < 13; c++) {
      for (const pl of players) {
        pl.groups.push(deck.pop());
      }
    }
    for (const pl of players) {
      pl.groups = autoArrangeHand(pl.groups, wildRank);
    }

    const openPile = [deck.pop()];
    return {
      mode,
      deck,
      openPile,
      wildIndicator: indicator,
      wildRank,
      players,
      currentSeat: 0,
      phase: "draw", // 'draw' | 'discard' | 'ended'
      pot: players.length * 200,
      winnerSeat: null,
      results: null,
    };
  }

  function startBotMatch(count) {
    audio.ensureCtx();
    audio.startBgm();
    audio.sfxShuffle();
    state.mode = "bot";
    state.localSeat = 0;
    state.selectedIds = [];
    state.hintCardId = null;
    state.hintUsedThisMatch = false;
    state.dealAnimPending = true;

    const players = [{ name: state.playerName, isBot: false }];
    for (let i = 1; i < count; i++) {
      players.push({ name: BOT_NAMES[i - 1], isBot: true });
    }
    state.match = createMatchData(players, "bot");
    showScreen("game");
    renderGame();
  }

  function startPassPlayMatch() {
    audio.ensureCtx();
    audio.startBgm();
    audio.sfxShuffle();
    state.mode = "pass";
    state.localSeat = 0;
    state.selectedIds = [];
    state.hintCardId = null;
    state.hintUsedThisMatch = false;
    state.dealAnimPending = true;

    const players = [
      { name: `${state.playerName} (P1)`, isBot: false },
      { name: "Player 2", isBot: false },
    ];
    state.match = createMatchData(players, "pass");
    showScreen("game");
    renderGame();
  }

  function activeSeatForRender() {
    if (!state.match) return 0;
    if (state.mode === "pass") return state.match.currentSeat;
    return state.localSeat;
  }

  function currentPlayer() {
    return state.match.players[state.match.currentSeat];
  }

  function localPlayer() {
    return state.match.players[activeSeatForRender()];
  }

  function flattenGroups(groups) {
    return groups.reduce((acc, g) => acc.concat(g), []);
  }

  function drawFromDeck(fromOpen) {
    const m = state.match;
    if (!m || m.phase !== "draw") return;
    const seat = m.currentSeat;
    if (state.mode === "online" && seat !== state.localSeat) return;

    if (state.mode === "online" && !state.isHost) {
      state.hostConn?.send({ type: fromOpen ? "DRAW_OPEN" : "DRAW_CLOSED" });
      return;
    }

    performDraw(seat, fromOpen);
  }

  function performDraw(seat, fromOpen) {
    const m = state.match;
    if (!m || m.phase !== "draw" || m.currentSeat !== seat) return;
    const pl = m.players[seat];

    let drawn = null;
    if (fromOpen) {
      if (m.openPile.length === 0) return;
      drawn = m.openPile.pop();
    } else {
      if (m.deck.length === 0) {
        if (m.openPile.length > 1) {
          const top = m.openPile.pop();
          m.deck = m.openPile.splice(0, m.openPile.length);
          for (let i = m.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [m.deck[i], m.deck[j]] = [m.deck[j], m.deck[i]];
          }
          m.openPile.push(top);
        } else {
          showToast("Deck empty — Round Draw!");
          return;
        }
      }
      drawn = m.deck.pop();
    }

    if (!drawn) return;
    if (pl.groups.length === 0) pl.groups.push([]);
    pl.groups[pl.groups.length - 1].push(drawn);
    m.phase = "discard";
    audio.sfxDeal();
    haptic("light");
    broadcastOnlineState();
    renderGame();
  }

  function discardSelectedCard() {
    const m = state.match;
    if (!m || m.phase !== "discard") return;
    if (state.selectedIds.length !== 1) {
      showToast("Select 1 card to discard");
      return;
    }
    const cardId = state.selectedIds[0];
    if (state.mode === "online" && !state.isHost) {
      state.hostConn?.send({ type: "DISCARD", cardId });
      state.selectedIds = [];
      return;
    }
    performDiscard(m.currentSeat, cardId);
  }

  function performDiscard(seat, cardId) {
    const m = state.match;
    if (!m || m.phase !== "discard" || m.currentSeat !== seat) return;
    const pl = m.players[seat];

    let removed = null;
    for (const g of pl.groups) {
      const idx = g.findIndex((c) => c.id === cardId);
      if (idx !== -1) {
        removed = g.splice(idx, 1)[0];
        break;
      }
    }
    pl.groups = pl.groups.filter((g) => g.length > 0);
    if (!removed) return;

    m.openPile.push(removed);
    pl.turnsTaken += 1;
    state.selectedIds = [];
    state.hintCardId = null;
    audio.sfxSnap();
    haptic("medium");
    advanceTurn();
  }

  function advanceTurn() {
    const m = state.match;
    const n = m.players.length;
    let next = (m.currentSeat + 1) % n;
    let guard = 0;
    while (m.players[next].dropped && guard < n) {
      next = (next + 1) % n;
      guard++;
    }
    m.currentSeat = next;
    m.phase = "draw";

    const activePlayers = m.players.filter((p) => !p.dropped);
    if (activePlayers.length === 1) {
      finishMatch(activePlayers[0].seat, "All opponents dropped!");
      return;
    }

    broadcastOnlineState();
    if (state.mode === "pass") {
      showPrivacyScreen(m.players[next].name);
    } else {
      renderGame();
      scheduleBotIfNeeded();
    }
  }

  function dropRound() {
    const m = state.match;
    if (!m || m.phase !== "draw") {
      showToast("You can only drop before drawing a card");
      return;
    }
    const seat = activeSeatForRender();
    if (m.currentSeat !== seat) return;
    if (state.mode === "online" && !state.isHost) {
      state.hostConn?.send({ type: "DROP" });
      return;
    }
    performDrop(seat);
  }

  function performDrop(seat) {
    const m = state.match;
    if (!m || m.phase !== "draw" || m.currentSeat !== seat) return;
    const pl = m.players[seat];
    pl.dropped = true;
    pl.dropPoints = pl.turnsTaken === 0 ? 20 : 40;
    showToast(`${pl.name} dropped (${pl.dropPoints} pts)`);
    audio.sfxError();
    advanceTurn();
  }

  function openDeclareConfirmation() {
    const m = state.match;
    if (!m || m.phase !== "discard") return;
    if (state.selectedIds.length !== 1) {
      showToast("Select 1 card to finish & declare");
      return;
    }
    const finishId = state.selectedIds[0];
    const pl = localPlayer();
    const clonedGroups = pl.groups
      .map((g) => g.filter((c) => c.id !== finishId))
      .filter((g) => g.length > 0);
    const check = validateHandGroups(clonedGroups, m.wildRank);

    el.declareGroupsPreview.innerHTML = "";
    check.evaluated.forEach((item, i) => {
      const row = document.createElement("div");
      row.className = "preview-row";
      const names = item.cards.map((c) => (c.suit === "JOKER" ? "🃏" : `${c.rank}${SUIT_SYMBOLS[c.suit]}`)).join(" ");
      row.innerHTML = `<span>Group ${i + 1}: ${names}</span><span class="meld-badge ${item.meta.css}">${item.meta.label}</span>`;
      el.declareGroupsPreview.appendChild(row);
    });

    el.declareSummaryText.textContent = check.isValidRummy
      ? "✅ Valid 13-Card Rummy! Confirm to win the table pot."
      : `⚠️ Invalid Declaration (${check.points} pts penalty if declared now).`;

    el.declareModal.classList.remove("hidden");
  }

  function confirmDeclare() {
    el.declareModal.classList.add("hidden");
    const m = state.match;
    if (!m || m.phase !== "discard" || state.selectedIds.length !== 1) return;
    const finishId = state.selectedIds[0];

    if (state.mode === "online" && !state.isHost) {
      state.hostConn?.send({ type: "DECLARE", cardId: finishId, groups: localPlayer().groups });
      return;
    }
    performDeclare(m.currentSeat, finishId);
  }

  function performDeclare(seat, finishCardId) {
    const m = state.match;
    if (!m || m.phase !== "discard" || m.currentSeat !== seat) return;
    const pl = m.players[seat];
    const cloned = pl.groups
      .map((g) => g.filter((c) => c.id !== finishCardId))
      .filter((g) => g.length > 0);

    const check = validateHandGroups(cloned, m.wildRank);
    if (check.isValidRummy) {
      pl.groups = cloned;
      finishMatch(seat, `${pl.name} declared valid Rummy!`);
    } else {
      // Invalid declaration penalty = 80 pts & dropped
      pl.dropped = true;
      pl.dropPoints = 80;
      audio.sfxError();
      showToast(`${pl.name} made an invalid declaration (80 pts)!`);
      advanceTurn();
    }
  }

  function finishMatch(winnerSeat, subtitle) {
    const m = state.match;
    m.phase = "ended";
    m.winnerSeat = winnerSeat;
    clearTimeout(state.botTimer);

    const results = m.players.map((pl) => {
      if (pl.seat === winnerSeat) {
        return { seat: pl.seat, name: pl.name, points: 0, status: "WINNER 👑" };
      }
      if (pl.dropped) {
        return { seat: pl.seat, name: pl.name, points: pl.dropPoints, status: `Dropped (${pl.dropPoints} pts)` };
      }
      const arranged = autoArrangeHand(flattenGroups(pl.groups), m.wildRank);
      const val = validateHandGroups(arranged, m.wildRank);
      return { seat: pl.seat, name: pl.name, points: val.points, status: `${val.points} pts` };
    });

    m.results = { subtitle, rows: results };
    if (winnerSeat === state.localSeat && state.mode !== "pass") {
      saveChips(state.chips + m.pot);
    }
    audio.sfxWin();
    broadcastOnlineState();
    renderGame();
    showResultModal();
  }

  // ==================== SMART BOT AI ====================
  function scheduleBotIfNeeded() {
    clearTimeout(state.botTimer);
    const m = state.match;
    if (!m || m.phase === "ended") return;
    const pl = currentPlayer();
    if (!pl.isBot) return;

    state.botTimer = setTimeout(() => runBotTurn(), 850);
  }

  function runBotTurn() {
    const m = state.match;
    if (!m || m.phase === "ended") return;
    const pl = currentPlayer();
    if (!pl.isBot) return;

    // 1. Decide Draw: check if top open card improves hand
    const flat = flattenGroups(pl.groups);
    const curCheck = validateHandGroups(autoArrangeHand(flat, m.wildRank), m.wildRank);
    let takeOpen = false;
    if (m.openPile.length > 0) {
      const topOpen = m.openPile[m.openPile.length - 1];
      if (isJokerCard(topOpen, m.wildRank)) {
        takeOpen = true;
      } else {
        const withOpen = [...flat, topOpen];
        const dropCand = findBestDiscard(withOpen, m.wildRank);
        const after = withOpen.filter((c) => c.id !== dropCand.id);
        const nextCheck = validateHandGroups(autoArrangeHand(after, m.wildRank), m.wildRank);
        if (nextCheck.points + 4 < curCheck.points || nextCheck.isValidRummy) {
          takeOpen = true;
        }
      }
    }

    performDraw(pl.seat, takeOpen);

    // 2. Decide Discard or Declare after brief pause
    state.botTimer = setTimeout(() => {
      const mNow = state.match;
      if (!mNow || mNow.phase !== "discard") return;
      const botCards = flattenGroups(pl.groups);
      const bestDrop = findBestDiscard(botCards, mNow.wildRank);
      const remaining = botCards.filter((c) => c.id !== bestDrop.id);
      const arranged = autoArrangeHand(remaining, mNow.wildRank);
      const check = validateHandGroups(arranged, mNow.wildRank);
      pl.groups = arranged;

      if (check.isValidRummy) {
        // Put bestDrop back temporarily so performDeclare removes it cleanly
        pl.groups[pl.groups.length - 1].push(bestDrop);
        performDeclare(pl.seat, bestDrop.id);
      } else {
        performDiscard(pl.seat, bestDrop.id);
      }
    }, 750);
  }

  // ==================== HAND INTERACTION HELPERS ====================
  function handleCardTap(cardId) {
    const m = state.match;
    if (!m || m.phase === "ended") return;
    const pl = localPlayer();

    // Tap-to-swap when exactly 1 card is already selected and user taps another while holding shift?
    // Even better for mobile: tap card 1 -> selected. Tap card 1 again -> deselect.
    // Tap card 2 -> if user wants to swap vs multi-select for GROUP:
    // Let's support: tapping adds/removes from selection (so GROUP works smoothly),
    // AND if 2 cards are selected, tapping SWAP or auto-group works; plus we keep selection crisp!
    const idx = state.selectedIds.indexOf(cardId);
    if (idx !== -1) {
      state.selectedIds.splice(idx, 1);
    } else {
      state.selectedIds.push(cardId);
    }
    audio.sfxSnap();
    haptic("light");
    renderHand();
    updateActionButtons();
  }

  function autoSortHand() {
    const m = state.match;
    if (!m) return;
    const pl = localPlayer();
    pl.groups = autoArrangeHand(flattenGroups(pl.groups), m.wildRank);
    state.selectedIds = [];
    audio.sfxShuffle();
    renderHand();
    updateActionButtons();
  }

  function groupSelectedCards() {
    const m = state.match;
    if (!m || state.selectedIds.length < 2) return;
    const pl = localPlayer();
    const selectedSet = new Set(state.selectedIds);
    const newGroup = [];

    for (const g of pl.groups) {
      for (const c of g) {
        if (selectedSet.has(c.id)) newGroup.push(c);
      }
    }
    pl.groups = pl.groups
      .map((g) => g.filter((c) => !selectedSet.has(c.id)))
      .filter((g) => g.length > 0);
    pl.groups.unshift(newGroup);
    state.selectedIds = [];
    audio.sfxSnap();
    renderHand();
    updateActionButtons();
  }

  function swapSelectedCards() {
    const m = state.match;
    if (!m || state.selectedIds.length !== 2) return;
    const pl = localPlayer();
    const [idA, idB] = state.selectedIds;
    let posA = null;
    let posB = null;
    pl.groups.forEach((g, gi) => {
      g.forEach((c, ci) => {
        if (c.id === idA) posA = { gi, ci };
        if (c.id === idB) posB = { gi, ci };
      });
    });
    if (!posA || !posB) return;
    const tmp = pl.groups[posA.gi][posA.ci];
    pl.groups[posA.gi][posA.ci] = pl.groups[posB.gi][posB.ci];
    pl.groups[posB.gi][posB.ci] = tmp;
    state.selectedIds = [];
    audio.sfxSnap();
    renderHand();
    updateActionButtons();
  }

  // ==================== RENDERING ====================
  function createCardElement(card, wildRank, options = {}) {
    const div = document.createElement("div");
    const joker = isJokerCard(card, wildRank);
    const isRed = card.suit === "H" || card.suit === "D";
    const suitClass = card.suit === "JOKER" ? "joker-suit" : isRed ? "red-suit" : "black-suit";

    div.className = "rummy-card";
    if (joker) div.classList.add("is-joker");
    if (options.selected) div.classList.add("selected");
    if (options.hint) div.classList.add("hint-highlight");
    if (options.dealAnim) div.classList.add("deal-anim");

    const rankText = card.suit === "JOKER" ? "★" : card.rank;
    const suitText = SUIT_SYMBOLS[card.suit] || "";

    div.innerHTML = `
      <div class="card-corner ${suitClass}">
        <span class="card-rank">${rankText}</span>
        <span class="card-suit">${suitText}</span>
      </div>
      <div class="card-center-suit ${suitClass}">${suitText}</div>
      ${joker ? `<span class="joker-glow-badge">${card.suit === "JOKER" ? "JOKER" : "WILD"}</span>` : ""}
    `;
    return div;
  }

  // ==================== ILLUSTRATED SVG CHARACTER HEADS ====================
  function getCharacterAvatarSvg(seatIndex) {
    const idx = ((seatIndex % 4) + 4) % 4;
    if (idx === 0) {
      // Golden Crown Prince (User)
      return `<svg class="char-avatar-svg" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="36" r="18" fill="#f7c99b" stroke="#5b2b0c" stroke-width="2"/>
        <path d="M16 26 L20 12 L28 20 L32 10 L36 20 L44 12 L48 26 Z" fill="#ffd24d" stroke="#8a5200" stroke-width="2"/>
        <circle cx="26" cy="35" r="2.3" fill="#2b1408"/><circle cx="38" cy="35" r="2.3" fill="#2b1408"/>
        <path d="M26 43 Q32 48 38 43" fill="none" stroke="#8a3c1b" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M18 54 Q32 48 46 54 L46 62 L18 62 Z" fill="#1e293b" stroke="#ffd24d" stroke-width="1.5"/>
      </svg>`;
    }
    if (idx === 1) {
      // Velvet Queen
      return `<svg class="char-avatar-svg" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M12 36 Q12 14 32 14 Q52 14 52 36 L52 52 L12 52 Z" fill="#3a1220"/>
        <circle cx="32" cy="36" r="17" fill="#fbd7b8" stroke="#5b2b0c" stroke-width="2"/>
        <path d="M20 22 L26 14 L32 20 L38 14 L44 22 Z" fill="#2ee59d" stroke="#ffd24d" stroke-width="1.8"/>
        <circle cx="26" cy="35" r="2.2" fill="#2b1408"/><circle cx="38" cy="35" r="2.2" fill="#2b1408"/>
        <path d="M27 43 Q32 47 37 43" fill="none" stroke="#c81e4a" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="15" cy="40" r="2.5" fill="#fff3c4"/><circle cx="49" cy="40" r="2.5" fill="#fff3c4"/>
      </svg>`;
    }
    if (idx === 2) {
      // Ace Maharaja
      return `<svg class="char-avatar-svg" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="38" r="17" fill="#e5a976" stroke="#4a2107" stroke-width="2"/>
        <path d="M14 28 Q32 8 50 28 Q48 16 32 14 Q16 16 14 28 Z" fill="#be123c" stroke="#ffd24d" stroke-width="2"/>
        <circle cx="32" cy="18" r="3.5" fill="#ffe27a" stroke="#991b1b" stroke-width="1.5"/>
        <circle cx="26" cy="36" r="2.2" fill="#1c0d04"/><circle cx="38" cy="36" r="2.2" fill="#1c0d04"/>
        <path d="M22 43 Q27 40 32 43 Q37 40 42 43" fill="none" stroke="#291206" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    }
    // Club VIP
    return `<svg class="char-avatar-svg" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="38" r="17" fill="#f5c69a" stroke="#3d1d06" stroke-width="2"/>
      <ellipse cx="32" cy="23" rx="22" ry="5" fill="#1e293b" stroke="#ffd24d" stroke-width="1.5"/>
      <path d="M20 22 L23 11 L41 11 L44 22 Z" fill="#1e293b" stroke="#ffd24d" stroke-width="1.5"/>
      <rect x="20" y="32" width="10" height="6" rx="2" fill="#0f172a" stroke="#ffd24d" stroke-width="1.2"/>
      <rect x="34" y="32" width="10" height="6" rx="2" fill="#0f172a" stroke="#ffd24d" stroke-width="1.2"/>
      <line x1="30" y1="35" x2="34" y2="35" stroke="#ffd24d" stroke-width="1.5"/>
      <path d="M27 45 Q32 48 37 45" fill="none" stroke="#7c2d12" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  function renderGame() {
    const m = state.match;
    if (!m) return;

    // Opponents Seated in VIP Leather Club Chairs Around Oval Table
    const viewerSeat = activeSeatForRender();
    const opponents = m.players.filter((pl) => pl.seat !== viewerSeat);
    const seatClasses = opponents.length === 1 ? ["seat-top"] : ["seat-left", "seat-top", "seat-right"];

    el.opponentsHud.innerHTML = "";
    opponents.forEach((pl, idx) => {
      const cardCount = flattenGroups(pl.groups).length;
      const isTurn = m.currentSeat === pl.seat && m.phase !== "ended";
      const posClass = seatClasses[idx % seatClasses.length];
      const chair = document.createElement("div");
      chair.className = `vip-chair ${posClass}${isTurn ? " active-turn" : ""}${pl.dropped ? " dropped" : ""}`;
      chair.innerHTML = `
        <div class="chair-backrest">
          ${getCharacterAvatarSvg(pl.seat)}
          <span class="chair-cards-pill">${cardCount} 🃏</span>
        </div>
        <div class="chair-nameplate">
          <span class="chair-name">${pl.name}</span>
          <span class="chair-status">${pl.dropped ? `Drop (${pl.dropPoints})` : isTurn ? "Playing..." : "Seated"}</span>
        </div>
      `;
      el.opponentsHud.appendChild(chair);
    });

    // User's Seated VIP Badge at Front Bottom Rim
    const viewerPlayer = m.players[viewerSeat];
    const isMyTurn = m.currentSeat === viewerSeat && m.phase !== "ended";
    if (el.playerSeatBadge && viewerPlayer) {
      el.playerSeatBadge.className = `player-seat-badge${isMyTurn ? " active-turn" : ""}`;
      el.playerSeatBadge.innerHTML = `
        ${getCharacterAvatarSvg(viewerSeat)}
        <div class="psb-info">
          <span class="psb-name">${viewerPlayer.name}</span>
          <span class="psb-role">${isMyTurn ? "⭐ YOUR TURN" : "VIP SEAT"}</span>
        </div>
      `;
    }

    // Turn Pill
    const cur = currentPlayer();
    if (m.phase === "ended") {
      el.turnText.textContent = "Match Complete!";
    } else if (isMyTurn) {
      el.turnText.textContent = m.phase === "draw" ? "Your Turn — Draw a Card" : "Your Turn — Discard or Declare";
    } else {
      el.turnText.textContent = `${cur.name}'s Turn...`;
    }
    el.turnDot.style.background = isMyTurn ? "#25d67e" : "#fbbf24";

    // Center Piles
    el.deckCountBadge.textContent = String(m.deck.length);
    el.discardCountLabel.textContent = `Discard: ${m.openPile.length}`;
    el.tablePotLabel.textContent = String(m.pot);

    el.wildJokerSlot.innerHTML = "";
    if (m.wildIndicator) {
      el.wildJokerSlot.appendChild(createCardElement(m.wildIndicator, m.wildRank));
    }

    el.openPileCard.innerHTML = "";
    if (m.openPile.length > 0) {
      const top = m.openPile[m.openPile.length - 1];
      el.openPileCard.appendChild(createCardElement(top, m.wildRank));
    }

    const canDraw = isMyTurn && m.phase === "draw";
    el.closedDeckBtn.classList.toggle("can-draw", canDraw);
    el.openPileBtn.classList.toggle("can-draw", canDraw && m.openPile.length > 0);

    renderHand();
    updateActionButtons();
    state.dealAnimPending = false;
  }

  function renderHand() {
    const m = state.match;
    if (!m) return;
    const pl = localPlayer();
    const val = validateHandGroups(pl.groups, m.wildRank);

    el.metricPure.textContent = `Pure Seq: ${val.pureCount}/1`;
    el.metricPure.className = `metric-pill ${val.pureCount >= 1 ? "ok" : "bad"}`;

    el.metricSeq.textContent = `Seqs: ${val.seqCount}/2`;
    el.metricSeq.className = `metric-pill ${val.seqCount >= 2 ? "ok" : "bad"}`;

    el.metricPts.textContent = `Pts: ${val.points}`;

    el.handGroups.innerHTML = "";
    val.evaluated.forEach((groupObj) => {
      const groupDiv = document.createElement("div");
      groupDiv.className = `meld-group ${groupObj.meta.css}`;

      const badge = document.createElement("span");
      badge.className = `meld-badge ${groupObj.meta.css}`;
      badge.textContent = groupObj.meta.label;
      groupDiv.appendChild(badge);

      const fan = document.createElement("div");
      fan.className = "meld-cards-fan";
      groupObj.cards.forEach((card, idx) => {
        const cardEl = createCardElement(card, m.wildRank, {
          selected: state.selectedIds.includes(card.id),
          hint: state.hintCardId === card.id,
          dealAnim: state.dealAnimPending,
        });
        if (state.dealAnimPending) {
          cardEl.style.animationDelay = `${Math.min(idx * 35, 320)}ms`;
        }
        cardEl.addEventListener("click", () => handleCardTap(card.id));
        fan.appendChild(cardEl);
      });
      groupDiv.appendChild(fan);
      el.handGroups.appendChild(groupDiv);
    });
  }

  function updateActionButtons() {
    const m = state.match;
    if (!m) return;
    const isMyTurn = m.currentSeat === activeSeatForRender() && m.phase !== "ended";
    const totalCards = flattenGroups(localPlayer().groups).length;

    el.btnGroup.disabled = state.selectedIds.length < 2;
    el.btnSwap.disabled = state.selectedIds.length !== 2;
    el.btnDiscard.disabled = !(isMyTurn && m.phase === "discard" && state.selectedIds.length === 1);
    el.btnDeclare.disabled = !(isMyTurn && m.phase === "discard" && totalCards === 14 && state.selectedIds.length === 1);
    el.btnDrop.disabled = !(isMyTurn && m.phase === "draw");
    el.btnSmartHint.disabled = state.hintUsedThisMatch || !(isMyTurn && m.phase === "discard");
  }

  function showPrivacyScreen(nextPlayerName) {
    el.privacyTitle.textContent = `Pass Device to ${nextPlayerName}`;
    el.privacyDesc.textContent = "Keep your 13 cards secret from your opponent!";
    el.privacyOverlay.classList.remove("hidden");
  }

  function showResultModal() {
    const m = state.match;
    if (!m || !m.results) return;
    const viewerSeat = activeSeatForRender();
    const won = m.winnerSeat === viewerSeat;
    el.resultCrown.textContent = won ? "🏆" : "🃏";
    el.resultTitle.textContent = won ? "Royal Victory!" : "Round Complete";
    el.resultSubtitle.textContent = m.results.subtitle;

    el.resultScoreboard.innerHTML = "";
    m.results.rows.forEach((r) => {
      const row = document.createElement("div");
      row.className = `score-row${r.seat === m.winnerSeat ? " winner-row" : ""}`;
      row.innerHTML = `<span>${r.name}</span><strong>${r.status}</strong>`;
      el.resultScoreboard.appendChild(row);
    });
    el.resultModal.classList.remove("hidden");
  }

  // ==================== PEERJS ONLINE MULTIPLAYER ====================
  function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let code = "";
    for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function cleanupPeer() {
    clearTimeout(state.botTimer);
    state.connections.forEach((c) => {
      try { c.close(); } catch (_) {}
    });
    state.connections = [];
    if (state.hostConn) {
      try { state.hostConn.close(); } catch (_) {}
      state.hostConn = null;
    }
    if (state.peer) {
      try { state.peer.destroy(); } catch (_) {}
      state.peer = null;
    }
  }

  function renderWaitingRoom() {
    el.waitingRoomCode.textContent = state.roomCode;
    el.waitingRoleBadge.textContent = state.isHost ? `HOSTING ${state.onlineSeats}P TABLE` : "JOINED TABLE";
    el.waitingPlayers.innerHTML = "";
    state.waitingPlayers.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = "waiting-player-row";
      row.innerHTML = `<span>${idx === 0 ? "👑 " : "🃏 "}${p.name}</span><span>Seat ${idx + 1}</span>`;
      el.waitingPlayers.appendChild(row);
    });
    const readyCount = state.waitingPlayers.length >= 2;
    el.btnStartOnline.classList.toggle("hidden", !(state.isHost && readyCount));
  }

  function broadcastOnlineState() {
    if (state.mode !== "online" || !state.isHost || !state.match) return;
    const payload = { type: "STATE", match: state.match };
    state.connections.forEach((conn) => {
      if (conn.open) conn.send(payload);
    });
  }

  function createOnlineRoom() {
    if (typeof window.Peer !== "function") {
      showToast("PeerJS unavailable — check connection");
      return;
    }
    cleanupPeer();
    audio.ensureCtx();
    audio.startBgm();

    state.mode = "online";
    state.isHost = true;
    state.localSeat = 0;
    state.roomCode = generateRoomCode();
    state.waitingPlayers = [{ seat: 0, name: state.playerName }];

    showScreen("waiting");
    el.waitingStatus.textContent = "Opening Royal P2P Table...";
    renderWaitingRoom();

    const peer = new window.Peer(`RUMMY-${state.roomCode}`);
    state.peer = peer;

    peer.on("open", () => {
      el.waitingStatus.textContent = `Share code ${state.roomCode} (${state.waitingPlayers.length}/${state.onlineSeats} joined)`;
    });

    peer.on("connection", (conn) => {
      if (state.waitingPlayers.length >= state.onlineSeats) {
        conn.on("open", () => conn.send({ type: "FULL" }));
        return;
      }
      state.connections.push(conn);
      conn.on("data", (msg) => handleHostIncoming(conn, msg));
      conn.on("close", () => {
        showToast("A player disconnected");
      });
    });

    peer.on("error", (err) => {
      showToast(`Room error: ${err.type || "connection"}`);
    });
  }

  function handleHostIncoming(conn, msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "HELLO") {
      const seat = state.waitingPlayers.length;
      const name = String(msg.name || `Player ${seat + 1}`).slice(0, 18);
      conn._seat = seat;
      state.waitingPlayers.push({ seat, name });
      el.waitingStatus.textContent = `${state.waitingPlayers.length}/${state.onlineSeats} players ready`;
      renderWaitingRoom();
      state.connections.forEach((c) => {
        if (c.open) c.send({ type: "LOBBY", players: state.waitingPlayers, seats: state.onlineSeats, seat: c._seat });
      });
      if (state.waitingPlayers.length === state.onlineSeats) {
        startOnlineMatchFromHost();
      }
    } else if (msg.type === "DRAW_CLOSED") {
      performDraw(conn._seat, false);
    } else if (msg.type === "DRAW_OPEN") {
      performDraw(conn._seat, true);
    } else if (msg.type === "DISCARD") {
      performDiscard(conn._seat, msg.cardId);
    } else if (msg.type === "DROP") {
      performDrop(conn._seat);
    } else if (msg.type === "DECLARE") {
      if (Array.isArray(msg.groups)) {
        state.match.players[conn._seat].groups = msg.groups;
      }
      performDeclare(conn._seat, msg.cardId);
    }
  }

  function startOnlineMatchFromHost() {
    audio.sfxShuffle();
    state.selectedIds = [];
    state.hintCardId = null;
    state.hintUsedThisMatch = false;
    state.dealAnimPending = true;
    state.match = createMatchData(
      state.waitingPlayers.map((p) => ({ name: p.name, isBot: false })),
      "online"
    );
    showScreen("game");
    broadcastOnlineState();
    renderGame();
  }

  function joinOnlineRoom(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
    if (code.length !== 5) {
      showToast("Enter a valid 5-letter room code");
      return;
    }
    if (typeof window.Peer !== "function") {
      showToast("PeerJS unavailable — check connection");
      return;
    }
    cleanupPeer();
    audio.ensureCtx();
    audio.startBgm();

    state.mode = "online";
    state.isHost = false;
    state.roomCode = code;
    state.waitingPlayers = [];
    showScreen("waiting");
    el.waitingStatus.textContent = `Connecting to ${code}...`;
    renderWaitingRoom();

    const peer = new window.Peer();
    state.peer = peer;

    peer.on("open", () => {
      const conn = peer.connect(`RUMMY-${code}`, { reliable: true });
      state.hostConn = conn;
      conn.on("open", () => {
        el.waitingStatus.textContent = "Connected! Waiting for host to deal...";
        conn.send({ type: "HELLO", name: state.playerName });
      });
      conn.on("data", (msg) => {
        if (!msg) return;
        if (msg.type === "FULL") {
          showToast("Room is full!");
          cleanupPeer();
          showScreen("lobby");
        } else if (msg.type === "LOBBY") {
          state.waitingPlayers = msg.players || [];
          state.onlineSeats = msg.seats || 2;
          if (typeof msg.seat === "number") state.localSeat = msg.seat;
          renderWaitingRoom();
        } else if (msg.type === "STATE") {
          const prevEnded = state.match?.phase === "ended";
          state.match = msg.match;
          if (el.gameScreen.classList.contains("hidden")) {
            state.dealAnimPending = true;
            showScreen("game");
          }
          renderGame();
          if (state.match.phase === "ended" && !prevEnded) {
            showResultModal();
          } else if (state.match.phase !== "ended") {
            el.resultModal.classList.add("hidden");
          }
        }
      });
      conn.on("error", () => showToast("Could not connect to host"));
    });

    peer.on("error", () => showToast("Room not found or offline"));
  }

  // ==================== EVENT LISTENERS ====================
  el.btnMusic.addEventListener("click", () => {
    audio.musicOn = !audio.musicOn;
    el.btnMusic.classList.toggle("muted", !audio.musicOn);
    if (el.clubEqualizer) el.clubEqualizer.classList.toggle("paused", !audio.musicOn);
    if (audio.musicOn) {
      audio.ensureCtx();
      audio.startBgm();
    } else {
      audio.stopBgm();
    }
  });

  el.btnSound.addEventListener("click", () => {
    audio.sfxOn = !audio.sfxOn;
    el.btnSound.classList.toggle("muted", !audio.sfxOn);
    if (audio.sfxOn) audio.sfxSnap();
  });

  el.btnRules.addEventListener("click", () => el.rulesModal.classList.remove("hidden"));
  el.btnCloseRules.addEventListener("click", () => el.rulesModal.classList.add("hidden"));

  el.btnHome.addEventListener("click", () => {
    cleanupPeer();
    state.mode = null;
    state.match = null;
    el.resultModal.classList.add("hidden");
    el.declareModal.classList.add("hidden");
    el.privacyOverlay.classList.add("hidden");
    showScreen("lobby");
  });

  el.btnFreeChips.addEventListener("click", () => {
    showRewardedAd(() => {
      saveChips(state.chips + 1000);
      audio.sfxWin();
      showToast("🪙 +1,000 Free Arcade Chips added!");
    });
  });

  el.onlineSeatsGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-seats]");
    if (!btn) return;
    state.onlineSeats = Number(btn.dataset.seats) || 2;
    el.onlineSeatsGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });

  el.btnCreateRoom.addEventListener("click", createOnlineRoom);
  el.btnJoinRoom.addEventListener("click", () => joinOnlineRoom(el.inputRoomCode.value));
  el.inputRoomCode.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinOnlineRoom(el.inputRoomCode.value);
  });

  document.querySelectorAll("[data-bot]").forEach((btn) => {
    btn.addEventListener("click", () => startBotMatch(Number(btn.dataset.bot) || 2));
  });

  el.btnPassPlay.addEventListener("click", startPassPlayMatch);

  el.btnChallengeLobby.addEventListener("click", () => shareChallenge());
  el.btnMoreGamesLobby.addEventListener("click", () => openExternalTelegram(MORE_GAMES_URL));
  el.btnChallengeResult.addEventListener("click", () => shareChallenge(state.mode === "online" ? state.roomCode : ""));
  el.btnMoreGamesResult.addEventListener("click", () => openExternalTelegram(MORE_GAMES_URL));

  el.btnCopyLink.addEventListener("click", () => {
    const link = `${BOT_APP_URL}?startapp=${state.roomCode}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(link).then(() => showToast("Invite link copied!")).catch(() => showToast(link));
    } else {
      showToast(link);
    }
  });

  el.btnShareRoom.addEventListener("click", () => shareChallenge(state.roomCode));
  el.btnStartOnline.addEventListener("click", startOnlineMatchFromHost);
  el.btnLeaveRoom.addEventListener("click", () => {
    cleanupPeer();
    state.mode = null;
    showScreen("lobby");
  });

  el.closedDeckBtn.addEventListener("click", () => drawFromDeck(false));
  el.openPileBtn.addEventListener("click", () => drawFromDeck(true));
  el.btnAutoSort.addEventListener("click", autoSortHand);
  el.btnGroup.addEventListener("click", groupSelectedCards);
  el.btnSwap.addEventListener("click", swapSelectedCards);
  el.btnDiscard.addEventListener("click", discardSelectedCard);
  el.btnDeclare.addEventListener("click", openDeclareConfirmation);
  el.btnConfirmDeclare.addEventListener("click", confirmDeclare);
  el.btnCancelDeclare.addEventListener("click", () => el.declareModal.classList.add("hidden"));
  el.btnDrop.addEventListener("click", dropRound);

  el.btnSmartHint.addEventListener("click", () => {
    const m = state.match;
    if (!m || state.hintUsedThisMatch || m.phase !== "discard") return;
    showRewardedAd(() => {
      const pl = localPlayer();
      const best = findBestDiscard(flattenGroups(pl.groups), m.wildRank);
      if (best) {
        state.hintCardId = best.id;
        state.hintUsedThisMatch = true;
        audio.sfxSnap();
        showToast("🃏 Smart Hint: Highlighted best card to discard!");
        renderHand();
        updateActionButtons();
      }
    });
  });

  el.btnPrivacyReady.addEventListener("click", () => {
    el.privacyOverlay.classList.add("hidden");
    renderGame();
  });

  el.btnPlayAgain.addEventListener("click", () => {
    el.resultModal.classList.add("hidden");
    if (state.mode === "bot") {
      startBotMatch(state.match.players.length);
    } else if (state.mode === "pass") {
      startPassPlayMatch();
    } else if (state.mode === "online" && state.isHost) {
      startOnlineMatchFromHost();
    } else {
      showToast("Waiting for host to deal next round...");
    }
  });

  el.btnResultLobby.addEventListener("click", () => {
    el.resultModal.classList.add("hidden");
    cleanupPeer();
    state.mode = null;
    state.match = null;
    showScreen("lobby");
  });

  // Auto-join via Telegram start_param or URL query
  function checkAutoJoin() {
    const params = new URLSearchParams(window.location.search);
    const startParam =
      tg?.initDataUnsafe?.start_param ||
      params.get("tgWebAppStartParam") ||
      params.get("startapp") ||
      params.get("room") ||
      "";
    const cleaned = String(startParam).trim().toUpperCase().replace(/[^A-Z]/g, "");
    if (cleaned.length === 5) {
      el.inputRoomCode.value = cleaned;
      joinOnlineRoom(cleaned);
    }
  }

  renderHeader();
  showScreen("lobby");
  checkAutoJoin();
})();
