"""Egyptian Arabic (Cairene) + English code-switching front end: text -> phoneme tokens with a stress feature.

Same interface as the MSA, Egyptian, Persian, Urdu and MSA + English front ends, so the model, annotation and training code
are unchanged.

  text -> phrases (split at pause punctuation, kept as tokens; number separators protected)
       -> runs of Arabic words and runs of Latin-script words
  Arabic runs:  arz_frontend + the Oddadmix espeak-ng fork (voice arz), exactly as tiny-voca-egyptian; the Arabic runs of one
                sentence go to it in one call, so they share the sentence's context (addressee gender, subject). Digits
                outside English names are Arabic: arz_frontend reads them as Egyptian numbers.
  English runs: dizione (CMUdict + a small G2P model + rules; Apache-2.0), the front end of tiny-voca / tiny-voca-english.
  "الـ" written before an English word (الـ meeting, بالـ email, للـ team, عالـ app) is the Egyptian article il: l, assimilated
  to a following coronal like before an Arabic sun letter (الـ team = it-team); after a word inside a phrase its vowel is
  optional (على الـ email = ʕala l-email).

* A token is one phoneme. Egyptian and English phonemes written the same in IPA (b t d k ɡ f v p s z ʃ ʒ h m n l w j ʔ, i, iː,
  uː, oː ...) are one token; the rest are separate (English ɹ ŋ θ ð tʃ dʒ ɾ, its other vowels and diphthongs; Egyptian
  ħ ʕ q x ɣ r, a/aː/ɑ/ɑː/e/eː/o/u ...). An Egyptian geminate is two identical consonant tokens.
* Stress is a parallel feature: Egyptian 1/2 from the arz voice (ˈ ˌ), English 0/1/2 from the lexicon.
* Punctuation, word boundaries and the utterance edges are tokens that may last zero frames.
* ``Phonemized.optional`` marks the article's vowel (and its ʔ) and a hamzat al-wasl inside a phrase; the aligner keeps them
  only when the recording has them, inference always says them.

``ARZ_ESPEAK_ROOT`` must point at the fork's build directory; ``DIZIONE_DATA`` at dizione's built data.
"""

from dataclasses import dataclass, field
import hashlib
import json
import os
import re
import subprocess
import unicodedata

FRONTEND_VERSION = "arzcs-1"
FRONTENDS = ("arzcs",)
FRONTEND_VARIABLE = "TINY_VOCA_FRONTEND"
_frontend = "arzcs"

PAD, BOS, EOS, SP, UNK = "<pad>", "<bos>", "<eos>", "<sp>", "<unk>"
SPECIALS = (PAD, BOS, EOS, SP, UNK)
PUNCTUATION = (",", ".", "?", "!", ";", ":", "…")
_PUNCT_MAP = {"،": ",", ",": ",", ".": ".", "؟": "?", "?": "?", "!": "!", "؛": ";", ";": ";", ":": ":", "…": "…"}
PAUSE_PUNCT = "،,.؟?!:;؛…"
AR_CONSONANTS = ("b", "t", "d", "k", "ɡ", "q", "ʔ", "f", "v", "p", "s", "z", "ʃ", "ʒ", "x", "ɣ", "ħ", "ʕ", "h",
                 "m", "n", "l", "r", "w", "j")
AR_VOWELS = ("a", "aː", "i", "iː", "u", "uː", "e", "eː", "o", "oː", "ɑ", "ɑː")
EN_CONSONANTS = ("p", "b", "t", "d", "k", "ɡ", "f", "v", "θ", "ð", "s", "z", "ʃ", "ʒ", "h",
                 "m", "n", "ŋ", "l", "ɹ", "j", "w", "tʃ", "dʒ", "ɾ", "ʔ")
EN_VOWELS = ("ə", "ɐ", "ɚ", "ᵻ", "ɪ", "i", "iː", "ɛ", "æ", "ʌ", "ɑː", "ɔ", "ɔː", "ʊ", "uː", "ɜː",
             "eɪ", "aɪ", "ɔɪ", "oʊ", "aʊ", "iə", "oː", "ɑːɹ", "ɔːɹ", "oːɹ", "ɪɹ", "ɛɹ", "ʊɹ", "aɪɚ", "aɪə", "əl", "n̩")
_uniq = lambda seq: tuple(dict.fromkeys(seq))
CONSONANTS = _uniq(AR_CONSONANTS + EN_CONSONANTS)
VOWELS = _uniq(p for p in AR_VOWELS + EN_VOWELS if p not in CONSONANTS)
PHONES = CONSONANTS + VOWELS
# Append-only: changing the order or removing a symbol invalidates checkpoints.
SYMBOLS = SPECIALS + PUNCTUATION + PHONES
SYMBOL_TO_ID = {symbol: index for index, symbol in enumerate(SYMBOLS)}
PHONE_SET = frozenset(PHONES)
PHONE_IDS = frozenset(SYMBOL_TO_ID[p] for p in PHONES) | {SYMBOL_TO_ID[UNK]}
VOICELESS = frozenset(("ʔ", "t", "ħ", "x", "s", "ʃ", "f", "q", "k", "h", "p", "θ", "tʃ"))
VOWEL_SET = frozenset(VOWELS)
_VOWEL_CHARS = frozenset("aiueoɑ")
_AR_CONSONANT_CHARS = frozenset(AR_CONSONANTS)
_STRESS = {"ˈ": 1, "ˌ": 2}
SUN_EN = frozenset(("t", "d", "s", "z", "n", "l", "ɹ", "ʃ", "θ", "ð"))   # English onsets the article assimilates to (not dʒ: Cairene ج is g)


class NothingToPronounce(ValueError):
    """The text has nothing to say."""


@dataclass(frozen=True)
class Phonemized:
    symbols: tuple
    ids: tuple
    stress: tuple
    unknown: tuple
    optional: tuple = field(default=())
    diacritized: tuple = field(default=())   # the IPA of the Arabic runs and the English runs, for inspection

    def __len__(self):
        return len(self.ids)


def frontend():
    return _frontend


def set_frontend(name):
    if name not in FRONTENDS:
        raise ValueError(f"front end must be one of {FRONTENDS}, not {name!r}")


def _espeak_root():
    return os.environ.get("ARZ_ESPEAK_ROOT", "/opt/projects/math-gsk8/espeak-ng-v3/build")


def _git_head(path):
    try:
        return subprocess.run(["git", "-C", path, "rev-parse", "--short=12", "HEAD"], capture_output=True, text=True,
                              timeout=10).stdout.strip() or "unknown"
    except Exception:
        return "unknown"


def _dizione():
    import dizione
    return dizione


def frontend_identity():
    return {"frontend_version": FRONTEND_VERSION, "phonemizer": "arz_frontend + espeak-ng fork (voice arz) + dizione",
            "symbols": list(SYMBOLS)}


def frontend_runtime():
    import arz_frontend
    h = hashlib.sha256()
    pkg = os.path.dirname(arz_frontend.__file__)
    for name in sorted(os.listdir(pkg)):
        if name.endswith(".py"):
            h.update(open(os.path.join(pkg, name), "rb").read())
    p = os.path.join(_espeak_root(), "espeak-ng-data", "arz_dict")
    if os.path.exists(p):
        h.update(open(p, "rb").read())
    h.update(open(__file__, "rb").read())
    try:
        dz = _dizione().identity()
    except Exception as e:
        dz = f"unavailable: {e!r}"
    return {"phonemizer": h.hexdigest(), "espeak_fork": _git_head(os.path.dirname(_espeak_root())),
            "arz_frontend": _git_head(os.path.dirname(pkg)), "dizione": dz}


def frontend_fingerprint():
    return hashlib.sha256(json.dumps(frontend_identity(), sort_keys=True, ensure_ascii=False).encode()).hexdigest()


_g2p = None
_ctx_cache = {}


def _get_g2p():
    global _g2p
    if _g2p is None:
        os.environ.setdefault("ARZ_ESPEAK_ROOT", _espeak_root())
        from arz_frontend import EgyptianG2P
        _g2p = EgyptianG2P()
    return _g2p


def _arabic_text(text):
    """The sentence without its Latin-script words: the context arz_frontend reads cues from."""
    return re.sub(r"\s+", " ", re.sub(r"[A-Za-z][A-Za-z0-9'.]*|ـ", " ", text)).strip()


def sentence_addressee(text):
    """'f' / 'm' / None: the addressee gender the sentence cues (arz_frontend.gender)."""
    try:
        from arz_frontend.gender import detect_addressee
    except ImportError:
        return None
    try:
        from arz_frontend.lexicon import for_root
        lex = for_root(_espeak_root())
    except Exception:
        lex = None
    try:
        return detect_addressee(_arabic_text(text), lex)
    except TypeError:
        return detect_addressee(_arabic_text(text))


def passage_addressee(text):
    return sentence_addressee(text)


def _egyptian(runs_, addressee=None, text=None):
    """IPA for each Arabic run of one sentence, in one arz_frontend call (shared context)."""
    if not runs_:
        return []
    ck = (tuple(runs_), addressee, text)
    if ck not in _ctx_cache:
        out = _get_g2p().process_phrases(list(runs_), addressee=addressee if addressee in ("m", "f") else None,
                                         text=_arabic_text(text) if text else None)
        if len(_ctx_cache) > 200_000:
            _ctx_cache.clear()
        _ctx_cache[ck] = [ph for _, ph in out]
    return _ctx_cache[ck]


# A . , : between two digits is part of a number (2.5, 1,500, 5:30): protected before the split.
_NUMBER_SEP = re.compile(r"(?<=\d)([.,:])(?=\d)")
_SEP_HOLD = {".": "", ",": "", ":": ""}
_SEP_BACK = str.maketrans({v: k for k, v in _SEP_HOLD.items()})
_AR_LETTER = re.compile(r"[ء-يٱ]")
# the article written for an English word: (و|ف)? (ب|ك)? ال + tatweel, (و|ف)? لل + tatweel, or ع + ال + tatweel (عالـ = على الـ)
_ARTICLE = re.compile(r"^(?P<pre>[وف]?[بك]?|[وف]?ع)(?P<al>ال|لل)ـ$|^(?P<only>[وف]?[بكل])ـ$")   # also a bare prefix: بـ processor, لـ Ahmed
_LATIN_TOKEN = re.compile(r"^[A-Za-z][A-Za-z0-9']*$|^[0-9]+[A-Za-z][A-Za-z0-9']*$")
_DIGITS = re.compile(r"^[0-9]+$")


def normalize(text):
    text = unicodedata.normalize("NFC", text).replace("’", "'").replace("‘", "'")
    text = _NUMBER_SEP.sub(lambda m: _SEP_HOLD[m.group(1)], text)
    text = re.sub(r"ـ(?!\s*[A-Za-z0-9])", "", text)                     # tatweel, except the article before Latin
    text = re.sub(r"(?<=[A-Za-z0-9])\+\+", " plus plus", text)
    text = re.sub(r"(?<=[A-Za-z0-9])\s*\+\s*(?=[A-Za-z0-9])", " plus ", text)
    text = re.sub(r"(?<=[A-Za-z])\s*&\s*(?=[A-Za-z])", " and ", text).replace("&", " و ")
    text = re.sub(r"[\"«»“”()\[\]{}<>*_~`|/\\]", " ", text)
    text = re.sub(r"(?<=[A-Za-z0-9])-(?=[A-Za-z0-9])", " ", text)       # check-in, USB-C, GPT-4
    text = re.sub(r"\s*-\s*", " ", text)
    text = re.sub(r"(?<=[A-Za-z])\.(?=[A-Za-z])", " dot ", text)        # Node.js, Booking.com
    text = re.sub(r"(?<=[0-9])(?=[ء-ي])|(?<=[ء-ي])(?=[0-9])", " ", text)   # 10دقايق
    text = re.sub(r"ـ\s*", "ـ ", text)
    return re.sub(r"\s+", " ", text).strip()


def split_phrases(text):
    """[(phrase, punct)] split at pause punctuation; punct is the closing mark or '' at the end."""
    parts = re.split(f"([{re.escape(PAUSE_PUNCT)}]+)", normalize(text))
    out = []
    for i in range(0, len(parts), 2):
        ph = parts[i].strip(); pu = parts[i + 1][0] if i + 1 < len(parts) else ""
        if ph and (_AR_LETTER.search(ph) or re.search(r"[A-Za-z0-9]", ph)):
            out.append((ph, pu))
        elif pu and out:
            out[-1] = (out[-1][0], out[-1][1] or pu)
    return out


def runs(phrase):
    """[(kind, text, article)]: kind 'ar' or 'en'; article = (prefix, al) of an English run written with الـ, else None.
    A number is English only right after an English word (iPhone 15, Windows 11, GPT 4); otherwise arz_frontend reads it."""
    out = []
    for w in phrase.split():
        m = _ARTICLE.match(w)
        if m:
            out.append(["art", ((m.group("pre") if m.group("al") else m.group("only")) or "", m.group("al") or ""), None]); continue
        if _LATIN_TOKEN.match(w):
            kind = "en"
        elif _DIGITS.match(w):
            kind = "en" if out and out[-1][0] == "en" else "ar"
            w = w.translate(_SEP_BACK) if kind == "ar" else w.translate(_SEP_BACK).replace(".", " point ")
        elif _AR_LETTER.search(w):
            kind = "ar"
        else:
            continue
        if out and out[-1][0] == kind:
            out[-1][1] += " " + w
        else:
            article = out.pop()[1] if out and out[-1][0] == "art" else None
            if article and kind != "en":                   # الـ before an Arabic word or a number: just Arabic
                pre, al = article; w = pre + al + w; article = None   # (a bare prefix glues back on: بـ + كتاب)
            out.append([kind, w, article])
    return [(k, t, a) for k, t, a in out if k != "art"]


_CONJ = {"و": ["w", "i"], "ف": ["f", "a"]}
_PREFIX = {"و": ["w", "i"], "ف": ["f", "a"], "ب": ["b", "i"], "ك": ["k", "a"], "ع": ["ʕ", "a"], "ل": ["l", "i"]}


def _article(pre, al, first_phone, phrase_initial):
    """Phones and optional flags of the article before an English word: Egyptian il."""
    ph, opt = [], []
    for ch in pre:
        ph += _PREFIX[ch]; opt += [0, 0]
    if al == "لل":                                           # للـ = li + l
        ph += ["l", "i"]; opt += [0, 0]
    elif not al:                                             # a bare prefix (بـ processor): no article
        return ph, opt
    elif not pre:
        ph, opt = (["ʔ", "i"], [1, 0]) if phrase_initial else (["i"], [1])
    ph.append(first_phone if first_phone in SUN_EN else "l"); opt.append(0)
    return ph, opt


def _english(run):
    """dizione on one English run -> list of words, each [(phone, stress)]."""
    words = []
    for is_punct, value in _dizione().pieces(run):
        if not is_punct:
            words += value
    return words


def tokenize_ipa(ipa):
    """arz IPA of one run -> list of words, each [(phone, stress, optional)]; ː after a consonant = geminate."""
    words = []
    for word in ipa.split():
        cur, pending, i = [], 0, 0
        while i < len(word):
            ch = word[i]
            if ch in _STRESS:
                pending = _STRESS[ch]; i += 1; continue
            long = i + 1 < len(word) and word[i + 1] == "ː"
            if ch in _VOWEL_CHARS:
                cur.append((ch + "ː" if long else ch, pending, 0)); pending = 0
            elif ch in _AR_CONSONANT_CHARS:
                cur.append((ch, 0, 0))
                if long:
                    cur.append((ch, 0, 0))
            elif ch == "ː":
                long = False
            else:
                cur.append((ch, 0, 0))                      # unknown: becomes <unk>
            i += 2 if long else 1
        if cur:
            words.append(cur)
    return words


def phonemize(text, addressee=None):
    """``addressee``: 'f' / 'm' for the whole text (passage-level); None = the text's own cues."""
    if not isinstance(text, str) or not text.strip():
        raise ValueError("text must not be empty")
    parts = split_phrases(text)
    if not parts:
        raise NothingToPronounce("the text has nothing to pronounce")
    phrase_runs = [runs(p) for p, _ in parts]
    ar = [t for rs in phrase_runs for k, t, _ in rs if k == "ar"]
    forced = addressee if addressee in ("m", "f") else None
    ipa = iter(_egyptian(ar, forced, text))
    symbols, stress, optional, shown, unknown = [BOS], [0], [0], [], []

    def add(sym, st=0, op=0):
        symbols.append(sym); stress.append(st); optional.append(op)

    for (phrase, punct), rs in zip(parts, phrase_runs):
        first = True
        for kind, run, article in rs:
            if kind == "ar":
                got = (next(ipa) or "").strip(); shown.append(got)
                words = tokenize_ipa(got)
                first_word = run.split()[0]
                if words and first_word in _CONJ:                 # و / ف standing before an English word: wi / fa
                    words[0] = [(p, 0, 0) for p in _CONJ[first_word]]
                elif words and not first and first_word[:1] == "ا" and len(words[0]) > 1 and words[0][0][0] == "ʔ":
                    words[0][0] = (words[0][0][0], words[0][0][1], 1)   # hamzat al-wasl inside a phrase: optional
                    words[0][1] = (words[0][1][0], words[0][1][1], 1)
            else:
                words = [[(p, s, 0) for p, s in w] for w in _english(run)]; shown.append(run)
                if words and words[0] and article:
                    ph, op = _article(*article, words[0][0][0], first)
                    words[0] = [(p, 0, o) for p, o in zip(ph, op)] + words[0]
            for w in words:
                if not w:
                    continue
                if symbols[-1] not in (BOS,) + PUNCTUATION:
                    add(SP)
                for p, st, op in w:
                    if p in PHONE_SET:
                        add(p, st, op)
                    else:
                        unknown.append(p); add(UNK)
                first = False
        if punct and symbols[-1] not in (BOS,) + PUNCTUATION:
            add(_PUNCT_MAP.get(punct, ","))
    add(EOS)
    if not any(s in PHONE_SET for s in symbols):
        raise NothingToPronounce("the text has nothing to pronounce")
    return Phonemized(tuple(symbols), tuple(SYMBOL_TO_ID[s] for s in symbols), tuple(stress), tuple(unknown),
                      tuple(optional), tuple(shown))


def prefetch(texts):
    """Interface parity with the MSA + English front end (nothing to batch: arz_frontend runs per sentence)."""
    return None


def drop(ph, remove):
    """Copy of ``ph`` without the token positions in ``remove`` (dropped optional tokens)."""
    remove = set(remove)
    keep = [i for i in range(len(ph.symbols)) if i not in remove]
    pick = lambda seq: tuple(seq[i] for i in keep) if seq else seq
    return Phonemized(pick(ph.symbols), pick(ph.ids), pick(ph.stress), ph.unknown, pick(ph.optional), ph.diacritized)


def is_phone(token_ids):
    return [int(i) in PHONE_IDS for i in token_ids]
