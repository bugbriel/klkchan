from app.services.tags import extract_tags


def test_extracts_lowercased_unique_tags_with_accents():
    assert extract_tags("Hola #Klk y #programación, otra vez #KLK") == {"klk", "programación"}


def test_ignores_single_characters_and_hashes_inside_words():
    assert extract_tags("#a no cuenta y mail#raro tampoco") == set()


def test_no_tags():
    assert extract_tags("texto sin etiquetas") == set()
