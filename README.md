# Секретный чемоданчик дедушки

Лид-магнит для Инстаграма: кодовое слово «ключ» → чемоданчик → курс «Ловушки, которые работают».

Внутри: тетрадь (5 ловушек), золотой ферзь (5 задач), карта (9 дебютов), дуэль (3 партии), кино (партия Морфи, 1858), письмо о курсе.

- `dist/Chemodan.html`: всё в одном файле, открывается в браузере без интернета.
- `tilda/T123.html`: код для блока T123 на Тильде. Загружает `dist/chemodan.js` через jsDelivr, ссылка закреплена на коммит.
- `src/content.js`: все тексты, ловушки и дебюты.
- После правок: `node tests/verify.cjs`, затем `python3 build.py`, коммит и новый хеш в `tilda/T123.html`.
- `python3 tools/map.py` заново рисует карту дебютов картинкой.

События `case_*` пишутся в `dataLayer`. Метрика не подключена. У ссылок на курс метки `utm_source=chemodan`, `utm_content` показывает, из какого предмета перешли.

Лицензия GPL-3.0-or-later. Доска: [Chessground 10.5.0](https://github.com/lichess-org/chessground), GPL-3.0-or-later. Фигуры: Cburnett, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Звуки ходов: Lichess. Шрифт Playfair Display: OFL, `src/OFL-Playfair.txt`.
