"""Prononciation française : espeak lit à l'anglaise certains mots (week-end, mais aussi « dos » ou « coud »)
et entoure ces passages de repères (en)…(fr) que la voix prononcerait. On les remplace ici par la forme française."""
import re

MOTS = {
    "wˈiːkˈɛnd": "wikˈɛnd", "wˈiːkˈɛndz": "wikˈɛnd", "plˈanɪŋ": "planˈiŋ", "pˈʊl": "pˈyl", "swˈɛt": "swˈit", "tˈiːʃˈɜːt": "tiʃˈœʁt",
    "θˈaŋksɡɪvɪŋ": "sɑ̃ksɡivˈiŋ", "stˈeɪk": "stˈɛk", "dˈɒs": "dˈo", "fˈʊt": "fˈut", "stɹˈɛs": "stʁˈɛs", "bˈɜːn": "bœʁn", "pˈɑːkɪŋ": "paʁkˈiŋ",
    "njˈuː jˈɔːk": "nujˈɔʁk", "fˈɛɹi": "feʁˈi", "kˈampɪŋ": "kɑ̃pˈiŋ", "θɹˈɪlə": "sʁilˈœʁ", "ʃˈeɪkspiə": "ʃɛkspˈiʁ", "pˈʌzəl": "pœzˈœl",
    "hˌaləʊˈiːn": "alowˈin", "ˈəʊpən": "opˈɛn", "mˈeɪl": "mˈɛl", "hˈɔːl": "ˈol", "mˈɑːkɪtɪŋ": "maʁketˈiŋ", "stˈɑːtˈʌp": "staʁtˈœp",
    "pˈiəsɪŋ": "piʁsˈiŋ", "ɐsˈɪdz": "asjˈe", "mˈaθs": "mˈat", "flˈaʃ": "flˈaʃ", "vˈeɪkʌt": "vekˈy", "tˈəʊst": "tˈost", "bɹˈɔːdweɪ": "bʁodwˈɛ",
    "ɛnθˈaʊziˌazmɪ": "ɑ̃tuzjˈasm", "ɛnθˈaʊziˌast": "ɑ̃tuzjˈast", "kˈaʊbˈɔɪz": "kobˈɔj", "lˈiːdəʃˌɪp": "lidœʁʃˈip", "mˈaɪðz": "mˈit", "ɹˈɪθm": "ʁˈitm",
    "jˈɒt": "jˈot", "njˈuːtən": "njutˈɔn", "dʒˈʊəɹi": "ʒyʁˈi", "pˈʊdɪŋ": "pudˈiŋ", "kˈaʊd": "kˈu", "pˈɑːk": "pˈaʁk", "ɡˈɒx": "ɡˈɔɡ", "skˈɒt": "skˈɔt",
    "ɛθnˈiːks": "ɛtnˈik", "ɔːθəntˈiːks": "otɑ̃tˈik", "mˈeəɹi": "maʁˈi",
}

def phonemes(tokenizer, texte):
    p = tokenizer.phonemize(texte, "fr-fr")
    p = re.sub(r"\(en\)(.*?)\(fr\)", lambda m: MOTS[m.group(1)], p)  # un mot inconnu arrête la fabrication : à ajouter ci-dessus
    p = p.replace("opˈɛn spˈas", "opˈɛn spˈɛs")
    assert "(" not in p, (texte, p)
    return p
