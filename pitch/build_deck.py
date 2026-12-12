# -*- coding: utf-8 -*-
"""Сборка питч-дека SmartMeet в .pptx (координаты в px холста 1920x1080)."""
import os
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Pt

PX = 6350
ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "design" / "banner"  # живые скриншоты MVP (снимаются design/banner/shoot.mjs)
DEMO_URL = "https://dam1r-dev.github.io/smartmeet/"
BG, CARD, CARD2 = "05070F", "0A1330", "0D1B4C"
INK, SOFT, MUTE = "EAF2FF", "C3D3F4", "8FA6D4"
CYAN, BLUE, LINE = "22E4FF", "3B82FF", "1E3A8A"
HEAD, BODY = os.environ.get("HEAD_FONT", "Rubik"), os.environ.get("BODY_FONT", "Inter")
PLAIN = ("05070F", "05070F")
ALT = ("07102B", "0B1A4D")
HERO = ("05070F", "0B2273")
HOT = ("0A2A9A", "5B35D5")

prs = Presentation()
prs.slide_width, prs.slide_height = Emu(1920 * PX), Emu(1080 * PX)


def rgb(h):
    return RGBColor.from_string(h)


def slide(bg=PLAIN, notes="", footer=True):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    f = s.background.fill
    if bg[0] == bg[1]:
        f.solid()
        f.fore_color.rgb = rgb(bg[0])
    else:
        f.gradient()
        f.gradient_angle = -30
        for stop, color, pos in zip(f.gradient_stops, bg, (0.0, 1.0)):
            stop.color.rgb = rgb(color)
            stop.position = pos
    s.notes_slide.notes_text_frame.text = notes
    if footer:
        text(s, 128, 988, 600, 40, "SmartMeet", 24, MUTE)
        text(s, 1592, 988, 200, 40, str(len(prs.slides)), 24, MUTE, align=PP_ALIGN.RIGHT)
    return s


def text(s, x, y, w, h, value, size, color=INK, bold=False, font=BODY,
         align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, shape=None):
    box = shape or s.shapes.add_textbox(Emu(x * PX), Emu(y * PX), Emu(w * PX), Emu(h * PX))
    tf = box.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    tf.vertical_anchor = anchor
    if shape is None:
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, line in enumerate(value.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = 1.08 if font == HEAD else 1.18
        r = p.add_run()
        r.text = line
        r.font.size = Pt(size / 2)
        r.font.bold = bold
        r.font.name = font
        r.font.color.rgb = rgb(color)
    return box


def box(s, x, y, w, h, fill=CARD, line=LINE, kind=MSO_SHAPE.ROUNDED_RECTANGLE, radius=24, width=2):
    sh = s.shapes.add_shape(kind, Emu(x * PX), Emu(y * PX), Emu(w * PX), Emu(h * PX))
    if kind == MSO_SHAPE.ROUNDED_RECTANGLE:
        sh.adjustments[0] = min(radius / min(w, h), 0.5)
    if fill:
        sh.fill.solid()
        sh.fill.fore_color.rgb = rgb(fill)
    else:
        sh.fill.background()
    if line:
        sh.line.color.rgb = rgb(line)
        sh.line.width = Pt(width / 2 * 1.5)
    else:
        sh.line.fill.background()
    sh.shadow.inherit = False
    return sh


def header(s, eyebrow, title):
    text(s, 128, 110, 1664, 40, eyebrow.upper(), 28, CYAN, True)
    text(s, 128, 170, 1664, 90, title, 62, INK, True, HEAD)


def cards(s, items, y, h, gap=32, title_size=40, body_size=29):
    """items: (метка, заголовок, текст, выделить)"""
    w = (1664 - gap * (len(items) - 1)) // len(items)
    for i, (tag, title, body, glow) in enumerate(items):
        x = 128 + i * (w + gap)
        box(s, x, y, w, h, line=CYAN if glow else LINE)
        text(s, x + 36, y + 36, w - 72, 40, tag, 25, CYAN, True)
        text(s, x + 36, y + 96, w - 72, 130, title, title_size, INK, True, HEAD)
        text(s, x + 36, y + 236, w - 72, h - 260, body, body_size, SOFT)


def table(s, rows, widths, y, row_h, size=27, hl_col=None):
    t = s.shapes.add_table(len(rows), len(widths), Emu(128 * PX), Emu(y * PX),
                           Emu(sum(widths) * PX), Emu(row_h * len(rows) * PX)).table
    t.first_row = False
    t.horz_banding = False
    for c, w in enumerate(widths):
        t.columns[c].width = Emu(w * PX)
    for r, row in enumerate(rows):
        t.rows[r].height = Emu(row_h * PX)
        for c, value in enumerate(row):
            cell = t.cell(r, c)
            cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(CARD2 if r == 0 else CARD)
            cell.margin_left = cell.margin_right = Emu(20 * PX)
            color = CYAN if r == 0 or c == hl_col else SOFT
            text(s, 0, 0, 0, 0, value, size, color, r == 0, anchor=MSO_ANCHOR.MIDDLE, shape=cell)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE


def qr_image(url):
    """PNG с QR-кодом рядом со скриптом (тёмно-синий на белом, как на баннере)."""
    import qrcode
    q =qrcode.QRCode(border=0, box_size=20, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(url)
    q.make(fit=True)
    img = q.make_image(fill_color="#0a1630", back_color="white")
    path = Path(__file__).with_name("qr-demo.png")
    img.save(path)
    return path


# 1. Обложка
s = slide(HERO, "Мы делаем SmartMeet: модульную AI-платформу нетворкинга для тех, кто проводит IT-мероприятия.", False)
for x, y, d, color, fill in ((1200, 240, 560, CYAN, None), (1300, 340, 360, BLUE, None), (1420, 460, 120, CYAN, CYAN)):
    box(s, x, y, d, d, fill, color, MSO_SHAPE.OVAL, width=3)
text(s, 128, 240, 1000, 40, "ПИТЧ · NARXOZ TECHNOPARK EXPO · 2026", 28, CYAN, True)
text(s, 128, 310, 1050, 180, "SmartMeet", 140, CYAN, True, HEAD)
text(s, 128, 510, 1000, 180, "Модульная AI-платформа нетворкинга для организаторов IT-мероприятий", 46, SOFT)
for i, name in enumerate(("Хакатоны", "Митапы", "Конференции", "Выставки")):
    chip = box(s, 128 + i * 262, 750, 246, 68, CARD2, BLUE, radius=34)
    text(s, 0, 0, 0, 0, name, 25, INK, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE, shape=chip)

# 2. Проблема
s = slide(notes="Проблема есть у двух сторон: участник не находит нужных людей, организатор не видит, сработал ли нетворкинг.")
header(s, "Проблема", "Нужные знакомства случаются случайно")
cards(s, [
    ("УЧАСТНИК", "Не знает, к кому подойти", "Партнёр, ментор или будущая команда может сидеть через два ряда.", False),
    ("УЧАСТНИК", "Контакты без смысла", "Через неделю в телефоне имена, но не помнится, о чём говорили.", False),
    ("ОРГАНИЗАТОР", "Не видит результата", "Нетворкинг обещан в программе, а сколько полезных знакомств состоялось, неизвестно.", False),
], 330, 520)

# 3. Спрос
s = slide(ALT, "Запрос пришёл от IT-комьюнити, которые организуют мероприятия. Назовите их только с их согласия и приведите настоящую цитату. Хабы и университеты пока целевые клиенты, а не подтверждённые.")
header(s, "Спрос", "Запрос пришёл от организаторов IT-комьюнити")
box(s, 128, 330, 780, 520, CARD2, CYAN)
text(s, 176, 380, 690, 40, "КТО ПРОСИЛ", 25, CYAN, True)
text(s, 176, 440, 690, 240, "«У нас нет единой платформы, чтобы люди находили друг друга и не тратили время зря»", 36, INK, True, HEAD)
text(s, 176, 710, 690, 110, "— KazIT Community\nИнтервью: 3–4 организации · готовы на пилот: 2", 28, SOFT)
for i, (who, why) in enumerate((
    ("IT-комьюнити", "Митапы и хакатоны. Отсюда пришёл первый запрос."),
    ("Astana Hub и хабы Алматы", "Крупные площадки с регулярными событиями. Целевые клиенты."),
    ("Университеты", "Дни карьеры, выставки, хакатоны. Удобно запускать под себя."),
)):
    y = 330 + i * 182
    box(s, 940, y, 852, 168)
    text(s, 980, y + 20, 780, 46, who, 32, CYAN, True, HEAD)
    text(s, 980, y + 76, 790, 80, why, 24, SOFT)

# 4. Решение
s = slide(notes="Весь сценарий в вебе, без установки приложения: QR на баннере или NFC-карта. Telegram-бот для уведомлений — в плане после пилотов.")
header(s, "Решение", "Три шага от QR-кода до нужного знакомства")
cards(s, [
    ("01", "Профиль за 1 минуту", "Сканируете QR или прикладываете NFC-карту и пишете, чем полезны и кого ищете.", True),
    ("02", "Пять нужных людей", "Получаете рекомендации с причиной и первой фразой для разговора.", True),
    ("03", "Взаимный мэтч", "Контакты открываются только при взаимном интересе, и вы встречаетесь на площадке.", True),
], 330, 520)

# 5. Продукт
s = slide(ALT, "Это живые экраны MVP на демо-событии, профили вымышленные. Слева лента рекомендаций с процентом и объяснением, справа NFC-карта участника. Контакты показываются только после взаимного интереса.")
text(s, 128, 230, 820, 40, "ПРОДУКТ · РАБОТАЕТ", 28, CYAN, True)
text(s, 128, 300, 820, 200, "Объяснение вместо чёрного ящика", 68, INK, True, HEAD)
text(s, 128, 540, 800, 200, "Каждая рекомендация идёт с процентом совпадения, причиной и первой фразой для разговора.", 40, SOFT)
text(s, 128, 780, 800, 80, "Живые экраны MVP · демо-событие, данные вымышлены", 27, MUTE)
for x, img in ((1010, "screen-feed.png"), (1410, "screen-card.png")):
    box(s, x - 8, 124, 384, 812, "0D1426", LINE, radius=44)
    s.shapes.add_picture(str(SHOTS / img), Emu(x * PX), Emu(132 * PX), Emu(368 * PX), Emu(796 * PX))

# 6. Интеграции и AI
s = slide(notes="Это план интеграций. LinkedIn даёт сторонним приложениям мало данных профиля, поэтому начинаем со входа и ссылки. Профили не парсим. Данные берём только с согласия.")
header(s, "Интеграции и AI", "Профиль собирается из того, что у вас уже есть")
cards(s, [
    ("СЕЙЧАС · AI", "Смысловой подбор", "Эмбеддинги e5 понимают русский, казахский и английский. Объяснение и первая фраза к каждому мэтчу.", True),
    ("ПЛАН · TELEGRAM", "Вход и уведомления", "Бот сообщает о взаимном интересе тем, кто сам его запустил.", False),
    ("ПЛАН · GITHUB", "Навыки из кода", "Публичные репозитории и языки, с согласия участника.", False),
    ("ПЛАН · LINKEDIN", "Опыт и контакт", "Сначала вход и ссылка на профиль. Больше данных, если позволят правила API.", False),
], 330, 480, title_size=36, body_size=27)
text(s, 128, 850, 1664, 50, "Только с согласия · контакты открываются при взаимном интересе · профиль можно удалить", 29, CYAN, align=PP_ALIGN.CENTER)

# 7. Модули
s = slide(ALT, "Три модуля уже работают в MVP. Остальные — после пилотов. Свои модули организаторы смогут подключать позже, через API.")
header(s, "Кастомизация", "Платформа, которую настраивают под себя")
modules = [
    ("MVP", "Профили и мэтчинг", "Анкета, подбор, объяснение, обмен контактами при взаимности."),
    ("MVP", "Кабинет организатора", "Сценарий подбора, своя анкета, бренд и живое превью ленты."),
    ("MVP", "NFC-карты события", "3D-дизайнер карты; после события на ней фото, материалы и сертификат."),
    ("ПЛАН", "Поиск команды", "Сборка команд на хакатоне по ролям."),
    ("ПЛАН", "Встречи и расписание", "Слот и место встречи, напоминания."),
    ("ПЛАН", "Спонсоры и свои модули", "Стенды и вакансии; свои модули через API."),
]
for i, (tag, name, desc) in enumerate(modules):
    x, y = 128 + (i % 3) * 565, 320 + (i // 3) * 255
    box(s, x, y, 534, 230, line=CYAN if tag == "MVP" else LINE)
    text(s, x + 32, y + 24, 470, 32, tag, 23, CYAN, True)
    text(s, x + 32, y + 68, 470, 48, name, 32, INK, True, HEAD)
    text(s, x + 32, y + 134, 470, 80, desc, 26, SOFT)
text(s, 128, 855, 1664, 50, "Нужные модули включаются, лишние выключаются: у митапа и выставки разные задачи", 29, CYAN, align=PP_ALIGN.CENTER)

# 8. AI и математика
s = slide(notes="Ищем не похожих, а взаимно полезных людей. Польза считается в обе стороны: что даю я тому, что ищешь ты, и наоборот; односторонняя польза снижает оценку. MMR не даёт показать пять одинаковых профилей. Веса зависят от сценария события. Объяснение собирается из полей двух профилей без языковой модели — поэтому оно не выдумывает. LLM для разбора свободного рассказа о себе — в плане.")
header(s, "Как это работает", "Ищем не похожих, а взаимно полезных людей")
steps = [("Профиль", "что даю, кого ищу, интересы, цель"), ("Векторы", "смысловые эмбеддинги e5: RU, KZ, EN"),
         ("Поиск", "кандидаты по смыслу в pgvector"), ("Ранжирование", "формула и разнообразие (MMR): топ-5"),
         ("Объяснение", "по полям двух профилей + первая фраза")]
for i, (name, desc) in enumerate(steps):
    x = 128 + i * 340
    box(s, x, 320, 292, 210)
    text(s, x + 20, 346, 260, 40, name, 29, CYAN, True, HEAD)
    text(s, x + 20, 406, 256, 110, desc, 25, SOFT)
    if i < 4:
        box(s, x + 298, 412, 36, 24, BLUE, None, MSO_SHAPE.RIGHT_ARROW)
box(s, 128, 580, 1664, 260, CARD2, CYAN)
text(s, 180, 615, 1580, 60, "Мэтч = wM · польза в обе стороны + wI · интересы + wG · цели", 40, INK, True, HEAD)
text(s, 180, 690, 1560, 50, "Веса под сценарий:  хакатон 0.50 / 0.15 / 0.35  ·  ярмарка вакансий 0.45 / 0.10 / 0.45  ·  конференция 0.55 / 0.20 / 0.25", 26, CYAN)
text(s, 180, 752, 1560, 80, "Односторонняя польза снижает оценку. Оценку считает математика, поэтому результат воспроизводим и объясним.", 28, SOFT)

# 9. Конкуренты
s = slide(ALT, "Мировые платформы существуют и умеют AI-подбор, это надо говорить прямо. Цены: pricing-страницы Brella и b2match предлагают связаться с продажами; цена Swapcard Starter по каталогу G2 от 610 долларов за 200 участников, проверено поиском 1 декабря 2026. Локальные разработки: в поиске нашли каталог hackathon.kz с поиском команды через Telegram. Перед защитой проверьте всё ещё раз.")
header(s, "Конкуренты", "Мировые платформы есть, наша ниша другая")
table(s, [
    ["", "Brella, Swapcard, Grip, b2match", "Telegram-чат, hackathon.kz", "SmartMeet"],
    ["Подбор людей", "Есть, в том числе с AI", "Вручную: чат или список участников", "Взаимная польза и объяснение"],
    ["Фокус", "Крупные деловые события и выставки", "Общение и поиск команды", "IT-события Казахстана, комьюнити и вузы"],
    ["Цена", "По запросу; Swapcard от $610 за 200 человек", "Бесплатно", "Доступный тариф в тенге"],
    ["Под себя", "Настройки поставщика", "Не настраивается", "Сценарий, анкета, бренд, NFC-карты"],
], [262, 480, 440, 482], 320, 108, 27, hl_col=3)

# 10. Преимущества
s = slide(notes="AI-подбор есть у многих, поэтому выигрываем не алгоритмом, а тем, что сложно скопировать. Требования закона РК о персональных данных проверяем с юристом.")
header(s, "Конкурентоспособность", "На чём мы выигрываем в своей нише")
cards(s, [
    ("01", "Взаимный мэтч", "Подбираем тех, кому полезны обе стороны, и объясняем почему.", True),
    ("02", "Под себя", "Организатор собирает платформу из модулей под формат события.", True),
    ("03", "Локально", "Telegram-first, русский, казахский и английский, оплата в тенге.", True),
    ("04", "По силам малым", "Запуск по QR без внедрения, тариф для комьюнити и вузов.", True),
], 330, 500, title_size=36, body_size=28)

# 11. Монетизация
s = slide(ALT, "Все цены являются гипотезой для проверки на интервью, а не рыночными данными. Себестоимость AI, хостинга и поддержки посчитаем на пилоте.")
header(s, "Монетизация", "Участникам бесплатно, платит организатор")
cards(s, [
    ("РАЗОВОЕ СОБЫТИЕ", "25 000 ₸", "Для митапов и хакатонов. Профили, мэтчинг, QR и отчёт. До 300 участников.", True),
    ("ПОДПИСКА", "100 000 ₸ в месяц", "Для хабов и университетов. Все события, свой бренд и набор модулей.", True),
    ("ДОПОЛНИТЕЛЬНО", "NFC-карты и спонсоры", "Брендированные NFC-карты участникам, спонсорские блоки, модули под заказ.", False),
], 320, 490)
text(s, 128, 840, 1664, 90, "Цены: гипотеза, проверяем на интервью.\nПервое пилотное событие бесплатно в обмен на данные и отзыв.", 29, CYAN, align=PP_ALIGN.CENTER)

# 12. Выход на клиентов
s = slide(notes="Идём от тёплых контактов к крупным площадкам. К хабам приходим уже с цифрами пилотов.")
header(s, "Выход на рынок", "Сначала комьюнити, потом вузы и хабы")
cards(s, [
    ("ШАГ 1 · ДЕКАБРЬ", "IT-комьюнити", "Бесплатный пилот у тех, кто дал запрос. Цель: цифры и отзыв.", True),
    ("ШАГ 2 · ВЕСНА 2027", "Университеты", "Хакатоны, дни карьеры и выставки. Первые платные события.", False),
    ("ШАГ 3 · ДАЛЬШЕ", "Хабы", "Astana Hub и хабы Алматы: подписка на все события с готовыми кейсами.", False),
], 330, 500)

# 13. Проверка
s = slide(ALT, "Тест 7-9 декабря. Результаты показываем как x из y, а не только процентами: выборка маленькая. После теста замените цели на факты.")
header(s, "Как проверим", "Пять гипотез для пилота")
table(s, [
    ["Гипотеза", "Метрика", "Цель"],
    ["Профиль не лень заполнять", "Завершили профиль / открыли QR", "≥ 60%"],
    ["Рекомендации уместны", "«Хочу познакомиться» / показы", "≥ 30%"],
    ["Возникает взаимность", "Участники хотя бы с одним мэтчем", "≥ 50%"],
    ["Знакомство полезно", "«Было полезно» / ответившие о встрече", "≥ 70%"],
    ["Организатор вернётся", "Согласны на следующий платный запуск", "1 из 3"],
], [600, 804, 260], 320, 88, 29, hl_col=2)
text(s, 128, 880, 1664, 40, "Цели наши, не рыночные данные.", 27, MUTE)

# 14. План
s = slide(notes="MVP готов и работает на демо-событии: его можно открыть по QR прямо сейчас. Дальше пилоты на реальных мероприятиях, затем интеграции и модули.")
header(s, "План", "MVP готов, дальше пилоты")
cards(s, [
    ("ГОТОВО · 6–9.12", "MVP работает", "Анкета, подбор на e5, взаимный мэтч, кабинет организатора, NFC-карты.", True),
    ("10–14.12", "Тест и защита", "Тест на 10–20 людях, исправления, демо на Expo.", True),
    ("ЯНВ–МАР 2027", "Пилоты", "Мероприятия комьюнити и вузов. Telegram-бот, GitHub и LinkedIn.", False),
    ("С АПРЕЛЯ 2027", "Платформа", "Модули, свой бренд, API для своих модулей.", False),
], 330, 480, title_size=36, body_size=28)

# 15. Финал
s = slide(HOT, "Заканчиваем запросом: пилотные площадки, менторство, контакты с хабами и вузами.", False)
text(s, 128, 130, 1664, 40, "SMARTMEET · ЧТО НАМ НУЖНО", 28, INK, True)
text(s, 128, 200, 1664, 180, "3 пилотных мероприятия, менторство и выход на хабы и вузы", 60, INK, True, HEAD)
text(s, 128, 480, 1200, 140, "Спасибо за внимание", 104, INK, True, HEAD)
text(s, 128, 700, 1200, 60, "Попробуйте демо: " + DEMO_URL.replace("https://", "").rstrip("/"), 36, INK)
text(s, 128, 800, 1300, 60, "Панжазов Дамир · Тг @akogdndm · damir.panzhazov@narxoz.kz", 36, INK)
qr_png = qr_image(DEMO_URL)
box(s, 1452, 440, 340, 340, "FFFFFF", None, radius=28)
s.shapes.add_picture(str(qr_png), Emu(1477 * PX), Emu(465 * PX), Emu(290 * PX), Emu(290 * PX))

out = Path(__file__).with_name("SmartMeet_pitch_v3.pptx")
prs.save(out)
print(out, len(prs.slides), "slides")
