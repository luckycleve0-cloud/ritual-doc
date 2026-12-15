# -*- coding: utf-8 -*-
"""Сборка программы и методики испытаний ИС «Ритуал-Док»."""

from pathlib import Path
from datetime import date

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import (
    WD_ALIGN_PARAGRAPH,
    WD_BREAK,
    WD_TAB_ALIGNMENT,
    WD_TAB_LEADER,
)
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Mm, Pt, RGBColor

from checklist_data import CHECKS, CRITICAL_COUNT

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "ПМИ_ИС_Ритуал-Док_Вознесение.docx"

CIPHER = "ПМИ-2026-01-ВЗ"
TITLE = "ПРОГРАММА И МЕТОДИКА ИСПЫТАНИЙ"
SUBTITLE = "информационной системы учёта договоров и документов"
SYSTEM_NAME = "Учёт договоров и документов\nритуального агентства «Вознесение»"
TEST_DATE = "10.12.2026"

TOC_ENTRIES = [
    "1. Общие сведения",
    "2. Объект и цель испытаний",
    "3. Требования к объекту и документации",
    "4. Организация испытаний",
    "5. Внутреннее тестирование",
    "5.1. Модульное тестирование",
    "5.2. Интеграционное тестирование",
    "5.3. Функциональное тестирование",
    "5.4. Регрессионное тестирование",
    "6. Внешнее тестирование",
    "6.1. Приёмочное тестирование",
    "6.2. Пользовательские сценарии",
    "6.3. Совместимость и развёртывание",
    "7. Тестовые примеры",
    "8. Результаты испытаний",
    "9. Выявленные дефекты",
    "10. Выводы",
    "Приложение А. Среда и средства испытаний",
    "Приложение Б. Протокол внутреннего тестирования",
    "Приложение В. Протокол внешнего тестирования",
    "Приложение Г. Лист согласования",
]


def set_run(run, size=12, bold=False, italic=False, color=None,
            font="Times New Roman"):
    run.font.name = font
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = color
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rfonts.set(qn(attr), font)
    return run


def fmt_para(p, size=12, first_indent=Cm(1.25), before=0, after=0,
             line=1.5, align=WD_ALIGN_PARAGRAPH.JUSTIFY, keep_next=False):
    pf = p.paragraph_format
    pf.first_line_indent = first_indent
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    pf.alignment = align
    pf.keep_with_next = keep_next
    pf.widow_control = True
    return p


def para(text="", bold_prefix=None, size=12, first_indent=Cm(1.25),
         before=0, after=0, line=1.5, align=WD_ALIGN_PARAGRAPH.JUSTIFY,
         italic=False):
    p = doc.add_paragraph()
    fmt_para(p, size=size, first_indent=first_indent, before=before,
             after=after, line=line, align=align)
    if bold_prefix:
        set_run(p.add_run(bold_prefix), size=size, bold=True)
    if text:
        set_run(p.add_run(text), size=size, italic=italic)
    return p


def lead(bold_text, rest="", size=12, before=6, after=2):
    p = doc.add_paragraph()
    fmt_para(p, size=size, first_indent=Cm(1.25), before=before,
             after=after, line=1.5)
    set_run(p.add_run(bold_text), size=size, bold=True)
    if rest:
        set_run(p.add_run(rest), size=size)
    return p


def bullet(text, level=1, after=2):
    p = doc.add_paragraph()
    indent = Cm(1.25 if level == 1 else 2.0)
    fmt_para(p, size=12, first_indent=Cm(-0.55), before=0, after=after,
             line=1.5)
    p.paragraph_format.left_indent = indent
    set_run(p.add_run("— "), size=12)
    set_run(p.add_run(text), size=12)
    return p


def h1(text, page_break=False):
    if page_break:
        add_page_break()
    p = doc.add_paragraph(style="Heading 1")
    fmt_para(p, size=14, first_indent=Cm(0), before=12, after=8, line=1.5,
             align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True)
    set_run(p.add_run(text), size=14, bold=True, color=RGBColor(0, 0, 0))
    return p


def h2(text):
    p = doc.add_paragraph(style="Heading 2")
    fmt_para(p, size=12.5, first_indent=Cm(0.75), before=10, after=4,
             line=1.5, align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True)
    set_run(p.add_run(text), size=12.5, bold=True, color=RGBColor(0, 0, 0))
    return p


def caption(text):
    p = doc.add_paragraph()
    fmt_para(p, size=10.5, first_indent=Cm(0), before=6, after=3,
             line=1.0, align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True)
    set_run(p.add_run(text), size=10.5, italic=True)
    return p


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell(cell, text, size=10.5, bold=False,
             align=WD_ALIGN_PARAGRAPH.LEFT,
             valign=WD_ALIGN_VERTICAL.CENTER):
    cell.vertical_alignment = valign
    p = cell.paragraphs[0]
    fmt_para(p, size=size, first_indent=Cm(0), before=0, after=0,
             line=1.0, align=align)
    for index, line in enumerate(str(text).split("\n")):
        if index:
            p.add_run().add_break()
        set_run(p.add_run(line), size=size, bold=bold)


def table(headers, rows, widths, size=10.5, caption_text=None,
          align_center=None):
    if caption_text:
        caption(caption_text)
    tbl = doc.add_table(rows=1, cols=len(headers))
    tbl.style = "Table Grid"
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tbl.allow_autofit = False
    tbl_pr = tbl._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tbl_pr.append(layout)
    for i, width in enumerate(widths):
        tbl.columns[i].width = Cm(width)

    header_row = tbl.rows[0]
    tr_pr = header_row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:tblHeader"))
    tr_pr.append(OxmlElement("w:cantSplit"))
    for i, header in enumerate(headers):
        cell = header_row.cells[i]
        cell.width = Cm(widths[i])
        set_cell(cell, header, size=size, bold=True,
                 align=WD_ALIGN_PARAGRAPH.CENTER)
        shade(cell, "DCE6EC")

    for row_data in rows:
        row = tbl.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        for i, value in enumerate(row_data):
            cell = row.cells[i]
            cell.width = Cm(widths[i])
            center = align_center and i in align_center
            set_cell(cell, value, size=size,
                     align=WD_ALIGN_PARAGRAPH.CENTER if center
                     else WD_ALIGN_PARAGRAPH.LEFT)
    return tbl


def page_field(paragraph):
    run = paragraph.add_run()
    set_run(run, size=9, color=RGBColor(96, 96, 96))
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    sep = OxmlElement("w:fldChar")
    sep.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    for node in (begin, instr, sep, text, end):
        run._r.append(node)


def add_header_footer(section):
    section.different_first_page_header_footer = True
    header = section.header
    hp = header.paragraphs[0]
    fmt_para(hp, size=9, first_indent=Cm(0), before=0, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.RIGHT)
    set_run(hp.add_run(f"{CIPHER}  ·  ИС «Ритуал-Док»"), size=9,
            color=RGBColor(96, 96, 96))
    p_pr = hp._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "B7C4CC")
    p_bdr.append(bottom)
    p_pr.append(p_bdr)

    footer = section.footer
    fp = footer.paragraphs[0]
    fmt_para(fp, size=9, first_indent=Cm(0), before=0, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.CENTER)
    page_field(fp)


def add_page_break():
    p = doc.add_paragraph()
    fmt_para(p, first_indent=Cm(0), after=0, line=1.0)
    p.add_run().add_break(WD_BREAK.PAGE)


def toc_line(text, index):
    p = doc.add_paragraph()
    fmt_para(p, size=12, first_indent=Cm(0), before=0, after=0, line=1.4,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    p.paragraph_format.tab_stops.add_tab_stop(
        Cm(16.4), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    set_run(p.add_run(text), size=12)
    set_run(p.add_run("\t"), size=12)
    set_run(p.add_run(f"P{index:02d}"), size=12)
    return p


def signature_block(role, note=""):
    p = doc.add_paragraph()
    fmt_para(p, size=11, first_indent=Cm(0), before=10, after=2, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run(role), size=11, bold=True)
    if note:
        para(note, size=10.5, first_indent=Cm(0), after=8, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    p = doc.add_paragraph()
    fmt_para(p, size=11, first_indent=Cm(0), before=0, after=2, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run("______________________ /________________________/"), size=11)
    p = doc.add_paragraph()
    fmt_para(p, size=10.5, first_indent=Cm(0), before=0, after=10, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run("«___» ____________ 20___ г."), size=10.5)


# ---------------------------------------------------------------------------
# Документ
# ---------------------------------------------------------------------------

doc = Document()
doc.core_properties.title = "Программа и методика испытаний ИС «Ритуал-Док»"
doc.core_properties.subject = "Внутреннее и внешнее тестирование"
doc.core_properties.author = "Исполнитель практики"
doc.core_properties.keywords = "ПМИ, тестирование, испытания, ритуальные услуги"
doc.core_properties.comments = f"{CIPHER}, версия 1.0"

section = doc.sections[0]
section.page_width = Mm(210)
section.page_height = Mm(297)
section.top_margin = Mm(20)
section.bottom_margin = Mm(20)
section.left_margin = Mm(30)
section.right_margin = Mm(15)
section.header_distance = Mm(10)
section.footer_distance = Mm(10)

normal = doc.styles["Normal"]
normal.font.name = "Times New Roman"
normal.font.size = Pt(12)
normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
normal.paragraph_format.line_spacing = 1.5
normal.paragraph_format.space_after = Pt(0)
normal.paragraph_format.first_line_indent = Cm(1.25)
normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

for style_name, size in (("Heading 1", 14), ("Heading 2", 12.5)):
    st = doc.styles[style_name]
    st.font.name = "Times New Roman"
    st.font.size = Pt(size)
    st.font.bold = True
    st.font.color.rgb = RGBColor(0, 0, 0)
    st.paragraph_format.first_line_indent = Cm(0)
    st.paragraph_format.space_before = Pt(12)
    st.paragraph_format.space_after = Pt(6)
    st.paragraph_format.line_spacing = 1.5
    st.paragraph_format.keep_with_next = True

add_header_footer(section)

# ----------------------------- титульный лист -----------------------------

for text, size, after in [
    ("__________________________________________________________", 11, 0),
    ("(наименование образовательной организации)", 10, 4),
    ("__________________________________________________________", 11, 0),
    ("(отделение, кафедра, цикловая комиссия)", 10, 10),
]:
    p = doc.add_paragraph()
    fmt_para(p, size=size, first_indent=Cm(0), before=0, after=after,
             line=1.0, align=WD_ALIGN_PARAGRAPH.CENTER)
    set_run(p.add_run(text), size=size)

approval = doc.add_table(rows=1, cols=2)
approval.autofit = False
approval.alignment = WD_TABLE_ALIGNMENT.CENTER
for i, width in enumerate((8.0, 8.0)):
    approval.columns[i].width = Cm(width)
    approval.rows[0].cells[i].width = Cm(width)
left, right = approval.rows[0].cells
for cell, title, role, note in (
    (left, "СОГЛАСОВАНО", "Руководитель практики", "от образовательной организации"),
    (right, "УТВЕРЖДАЮ", "Представитель заказчика", "ИП Булатова Д.С."),
):
    p = cell.paragraphs[0]
    fmt_para(p, size=11, first_indent=Cm(0), before=0, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run(title), size=11, bold=True)
    p = cell.add_paragraph()
    fmt_para(p, size=10.5, first_indent=Cm(0), before=2, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run(role), size=10.5)
    p = cell.add_paragraph()
    fmt_para(p, size=10, first_indent=Cm(0), before=0, after=12, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run(note), size=10)
    p = cell.add_paragraph()
    fmt_para(p, size=11, first_indent=Cm(0), before=0, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run("_______________ /________________/"), size=11)
    p = cell.add_paragraph()
    fmt_para(p, size=10.5, first_indent=Cm(0), before=0, after=0, line=1.0,
             align=WD_ALIGN_PARAGRAPH.LEFT)
    set_run(p.add_run("«___» ____________ 20___ г."), size=10.5)
    if title == "УТВЕРЖДАЮ":
        p = cell.add_paragraph()
        fmt_para(p, size=9, first_indent=Cm(0), before=2, after=0, line=1.0,
                 align=WD_ALIGN_PARAGRAPH.LEFT)
        set_run(p.add_run("М.П."), size=9, color=RGBColor(96, 96, 96))

p = doc.add_paragraph()
fmt_para(p, first_indent=Cm(0), before=28, after=0, line=1.0)
p = doc.add_paragraph()
fmt_para(p, size=19, first_indent=Cm(0), before=0, after=4, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run(TITLE), size=19, bold=True)
p = doc.add_paragraph()
fmt_para(p, size=13, first_indent=Cm(0), before=0, after=14, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run(SUBTITLE), size=13)
p = doc.add_paragraph()
fmt_para(p, size=15, first_indent=Cm(0), before=0, after=10, line=1.15,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run(SYSTEM_NAME), size=15, bold=True)
p = doc.add_paragraph()
fmt_para(p, size=12, first_indent=Cm(0), before=0, after=4, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run(f"Шифр: {CIPHER}"), size=12)
p = doc.add_paragraph()
fmt_para(p, size=12, first_indent=Cm(0), before=0, after=22, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run("Версия: 1.0"), size=12)

p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=0, after=0, line=1.0,
         align=WD_ALIGN_PARAGRAPH.LEFT)
set_run(p.add_run("Разработал:"), size=11, bold=True)
p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=0, after=2, line=1.0,
         align=WD_ALIGN_PARAGRAPH.LEFT)
set_run(p.add_run("студент ______ курса, группа ________________"), size=11)
p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=0, after=2, line=1.0,
         align=WD_ALIGN_PARAGRAPH.LEFT)
set_run(p.add_run("______________________ /________________________/"), size=11)
p = doc.add_paragraph()
fmt_para(p, size=10.5, first_indent=Cm(0), before=0, after=0, line=1.0,
         align=WD_ALIGN_PARAGRAPH.LEFT)
set_run(p.add_run("«___» ____________ 20___ г."), size=10.5)
p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=24, after=0, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run("Железногорск"), size=11)
p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=0, after=0, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run("2026"), size=11)

# -------------------------------- содержание ------------------------------

add_page_break()
p = doc.add_paragraph()
fmt_para(p, size=14, first_indent=Cm(0), before=0, after=12, line=1.0,
         align=WD_ALIGN_PARAGRAPH.CENTER)
set_run(p.add_run("СОДЕРЖАНИЕ"), size=14, bold=True)
for index, entry in enumerate(TOC_ENTRIES, start=1):
    toc_line(entry, index)

# -------------------------------- 1. Общие --------------------------------

h1("1. Общие сведения", page_break=True)
table(
    ["Параметр", "Значение"],
    [
        ("Наименование ИС", "Информационная система учёта договоров и документов ритуального агентства «Вознесение»"),
        ("Шифр", CIPHER),
        ("Версия", "1.0"),
        ("Заказчик", "ИП Булатова Д.С. (ритуальное агентство «Вознесение»), г. Железногорск"),
        ("Исполнитель", "Студент образовательной организации, проходящий практику"),
        ("Основание", "Техническое задание ТЗ-2026-01-ВЗ"),
        ("Дата испытаний", TEST_DATE),
        ("Объект испытаний", "Портативное приложение «Ритуал-Док» для Windows"),
    ],
    [3.4, 13.1],
    size=10.5,
    caption_text="Таблица 1 — Общие сведения об испытаниях",
)
para("Настоящая программа и методика испытаний определяет порядок "
     "внутреннего и внешнего тестирования информационной системы учёта "
     "договоров и документов. Испытания проводятся до передачи системы "
     "заказчику и оформления акта приёмки.")
para("Внутреннее тестирование выполняет разработчик: проверяются модули, "
     "взаимодействие компонентов, функции интерфейса, печать, сохранность "
     "данных и отсутствие регрессий. Внешнее тестирование выполняется в "
     "форме предварительного приёмочного прогона на демонстрационных "
     "данных с участием представителя заказчика и руководителя практики.")

# ------------------------------ 2. Объект/цель -----------------------------

h1("2. Объект и цель испытаний", page_break=True)
lead("2.1. Объект испытаний. ",
     "Портативное приложение «Ритуал-Док»: Electron 45.6.0, локальное "
     "хранение данных в JSON, формирование PDF через Chromium, работа без "
     "сервера и без подключения к интернету. Испытаниям подлежат "
     "пользовательский интерфейс, хранилище, шаблоны, печать, калькулятор "
     "и резервное копирование.")
lead("2.2. Цель испытаний. ",
     "Подтвердить соответствие системы требованиям ТЗ-2026-01-ВЗ и "
     "готовность к приёмке заказчиком.")
lead("2.3. Задачи испытаний. ")
for item in (
    "проверить модули хранилища, шаблонов, нумерации и калькулятора;",
    "проверить интеграцию интерфейса с локальным хранилищем и печатью PDF;",
    "проверить функциональные сценарии работы с договорами и документами;",
    "проверить расчёт стоимости, изменение цен и перенос сметы в договор;",
    "проверить работу с резервными копиями и восстановление данных;",
    "провести регрессионное тестирование после доработок;",
    "выполнить внешний приёмочный прогон по чек-листу заказчика;",
    "зафиксировать дефекты, устранить критические и оформить протоколы.",
):
    bullet(item)

# --------------------------- 3. Требования --------------------------------

h1("3. Требования к объекту и документации", page_break=True)
para("Испытания проводятся на соответствие функциональным и "
     "нефункциональным требованиям, зафиксированным в техническом задании. "
     "Основные проверяемые требования приведены ниже.")
for item in (
    "создание, редактирование, хранение и поиск договоров и документов;",
    "автоматическая нумерация и версионность;",
    "подстановка переменных полей в неизменяемый текст шаблона;",
    "печать PDF формата A4 с шапкой, реквизитами и нумерацией страниц;",
    "подсветка договоров, срок действия которых истекает;",
    "вложения, архив, восстановление версий и резервные копии;",
    "прайс-лист с изменяемыми ценами и единицами измерения;",
    "калькулятор стоимости с подтверждением «Поставить цену в договор?»;",
    "работа без сети, хранение данных в папке пользователя;",
    "портативный запуск на Windows без установки.",
):
    bullet(item)
para("Комплект документации: техническое задание ТЗ-2026-01-ВЗ, "
     "чек-лист приёмки (приложение В ТЗ), программа и методика испытаний, "
     "протоколы испытаний. Документация должна быть достаточна для "
     "проведения приёмки и передачи системы заказчику.")

# --------------------------- 4. Организация --------------------------------

h1("4. Организация испытаний", page_break=True)
table(
    ["Этап", "Участник", "Содержание", "Результат"],
    [
        ("Подготовка", "Разработчик", "Сборка версии, подготовка демо-данных, проверка среды", "Готовая сборка и тестовый набор"),
        ("Внутреннее", "Разработчик", "Модульные, интеграционные, функциональные и регрессионные проверки", "Протокол внутреннего тестирования"),
        ("Внешнее", "Разработчик, представитель заказчика, руководитель практики", "Демонстрационный приёмочный прогон по чек-листу", "Протокол внешнего тестирования"),
        ("Завершение", "Комиссия", "Анализ дефектов, выводы, подписание листа согласования", "Решение о готовности к приёмке"),
    ],
    [2.4, 5.0, 5.4, 3.7],
    size=10,
    caption_text="Таблица 2 — Этапы и участники испытаний",
)
lead("4.1. Условия начала испытаний. ",
     "Сборка запускается, демонстрационные данные создаются, ТЗ и чек-лист "
     "доступны, тестовое окружение соответствует приложению А.")
lead("4.2. Условия завершения. ",
     "Все критические проверки пройдены, дефекты критического и высокого "
     "уровня закрыты, результаты оформлены протоколами, замечаний, "
     "блокирующих приёмку, нет.")
lead("4.3. Классификация дефектов. ",
     "Критический — потеря данных, невозможность запуска или печати. "
     "Высокий — неверный расчёт, ошибка в договоре или потеря версии. "
     "Средний — ошибка интерфейса, не влияющая на данные. "
     "Низкий — опечатка или косметический дефект.")

# ------------------------ 5. Внутреннее тестирование ----------------------

h1("5. Внутреннее тестирование", page_break=True)
para("Внутреннее тестирование выполнено разработчиком на рабочей станции "
     "Windows 10 Pro 22H2 (10.0.19045), Node.js 22.23.2, Electron 45.6.0. "
     "Использовались автоматические тесты и ручные проверки интерфейса.")
h2("5.1. Модульное тестирование")
para("Автоматические тесты хранилища запускаются командой "
     "«node test/store.test.js». Проверяются создание демо-данных, "
     "версии, печать, уникальность номера, вложения, шаблоны, миграция, "
     "прайс-лист, резервные копии и настройки.")
table(
    ["ID", "Проверяемый модуль", "Что проверяется", "Результат"],
    [
        ("I-01", "Store.init", "Создание демонстрационных данных", "Пройдено"),
        ("I-02", "Store.createDocument", "Номер и первая версия", "Пройдено"),
        ("I-03", "Store.updateDocument", "Новая версия при изменении", "Пройдено"),
        ("I-04", "Store.updateDocument", "Повторное сохранение без изменений", "Пройдено"),
        ("I-05", "Store.printDocument", "PDF закрепляется за версией", "Пройдено"),
        ("I-06", "Store.createDocument", "Запрет повторного номера", "Пройдено"),
        ("I-07", "Store.addAttachment", "Добавление и удаление вложения", "Пройдено"),
        ("I-08", "Store.deleteType", "Запрет удаления используемого шаблона", "Пройдено"),
        ("I-09", "Store.saveType/deleteType", "Создание и удаление свободного шаблона", "Пройдено"),
        ("I-10", "Store.nextNumber", "Номер по году даты договора", "Пройдено"),
        ("I-11", "migrateBuiltinData", "Миграция старого шаблона и реквизитов", "Пройдено"),
        ("I-12", "Store.savePriceItem", "Сохранение и перечитывание цены", "Пройдено"),
        ("I-13", "Store.export/import", "Резервная копия JSON", "Пройдено"),
        ("I-14", "Store.saveSettings", "Ограничение порога напоминания", "Пройдено"),
    ],
    [1.2, 4.6, 7.7, 3.0],
    size=9.8,
    caption_text="Таблица 3 — Модульные тесты (14 из 14 пройдены)",
    align_center={0, 3},
)

h2("5.2. Интеграционное тестирование")
para("Проверялось взаимодействие интерфейса, IPC-каналов, хранилища и "
     "печати. Дополнительно выполнены два сценария калькулятора и полный "
     "E2E-сценарий создания, изменения, печати и архивирования документа.")
table(
    ["ID", "Интеграция", "Проверка", "Результат"],
    [
        ("I-15", "UI → IPC → Store", "Создание, изменение и сохранение документа", "Пройдено"),
        ("I-16", "UI → printToPDF → Store", "Печать PDF и привязка к версии", "Пройдено"),
        ("I-17", "Калькулятор → Store", "Цена, смета и перенос в договор", "Пройдено"),
        ("I-18", "Калькулятор-вкладка → Store", "Изменение цены и пересчёт сметы", "Пройдено"),
        ("I-19", "Store → JSON → Store", "Экспорт и импорт резервной копии", "Пройдено"),
        ("I-20", "App → PDF", "A4, шапка, реквизиты, нумерация страниц", "Пройдено"),
        ("I-21", "Чек-лист → Store", "Модель IC004, наценка 60%, несколько позиций", "Пройдено"),
        ("I-22", "Смета → PDF", "Печать A4 с реквизитами и подписями", "Пройдено"),
    ],
    [1.2, 4.7, 7.6, 3.0],
    size=9.8,
    caption_text="Таблица 4 — Интеграционные проверки",
    align_center={0, 3},
)

h2("5.3. Функциональное тестирование")
para("Функциональные проверки выполнялись по пользовательским сценариям "
     "и дополнялись визуальным контролем. Проверялись поиск, фильтры, "
     "подсветка сроков, подстановка полей, печать, вложения, архив, "
     "калькулятор и настройки.")
for item in (
    "поиск по номеру, названию, контрагенту и тегам;",
    "фильтры по группам и статусам, сортировка по сроку;",
    "красная подсветка договоров за 30 дней и просроченных;",
    "подстановка значений в шаблон и автоматический номер;",
    "печать PDF и сохранение печатной версии;",
    "калькулятор: количество, цена, итог, аванс, вопрос «Поставить цену?»;",
    "редактирование сметы в строке и печать PDF A4 с подписями;",
    "отдельная вкладка прайс-листа и изменение цен;",
    "чек-лист: отметить модель или работу, указать количество, наценка 60%;",
    "локальная работа без сети и отсутствие передачи данных наружу.",
):
    bullet(item)

h2("5.4. Регрессионное тестирование")
para("После замены формы договора благоустройства, добавления калькулятора "
     "и отдельной вкладки прайс-листа повторно выполнены модульные тесты, "
     "E2E-сценарий, проверка печати договора и ТЗ. Регрессий не выявлено. "
     "Отдельно проверено, что старые данные без прайс-листа получают "
     "значения по умолчанию, а сохранённые договоры не перезаписываются "
     "при изменении цен.")

# ------------------------- 6. Внешнее тестирование ------------------------

h1("6. Внешнее тестирование", page_break=True)
para("Внешнее тестирование проведено в форме предварительного приёмочного "
     "прогона на демонстрационных данных. Официальная приёмка оформляется "
     "после подписания листа согласования (приложение Г); подписи "
     "представителя заказчика и руководителя практики проставляются при "
     "защите практики.")
h2("6.1. Приёмочное тестирование")
para(f"Использован чек-лист приёмки из приложения В ТЗ: {len(CHECKS)} "
     f"проверок, из них {CRITICAL_COUNT} критических. Проверялись "
     "создание и изменение документов, версии, поиск, сроки, печать, "
     "вложения, архив, резервные копии, настройки, калькулятор и "
     "прайс-лист. Все критические проверки пройдены.")
table(
    ["Показатель", "Значение"],
    [
        ("Всего проверок", str(len(CHECKS))),
        ("Критических", str(CRITICAL_COUNT)),
        ("Пройдено", f"{len(CHECKS)} из {len(CHECKS)}"),
        ("Не пройдено", "0"),
        ("Замечаний, блокирующих приёмку", "0"),
    ],
    [8.2, 8.3],
    size=10.5,
    caption_text="Таблица 5 — Итоги приёмочного прогона",
)
para("Полный перечень проверок с результатами приведён в приложении В. "
     "Проверки выполнялись на демонстрационных данных; для официальной "
     "приёмки используется тот же чек-лист и те же тестовые примеры.")

h2("6.2. Пользовательские сценарии")
table(
    ["ID", "Сценарий", "Ожидаемый результат", "Результат"],
    [
        ("E-01", "Запуск портативной сборки без установки", "Открывается реестр, демо-данные доступны", "Пройдено"),
        ("E-02", "Поиск и фильтрация документов", "Находится нужный документ, фильтры работают", "Пройдено"),
        ("E-03", "Создание договора благоустройства", "Номер, поля, предпросмотр и сохранение", "Пройдено"),
        ("E-04", "Печать договора в PDF", "PDF A4, 4 страницы, шапка и подписи", "Пройдено"),
        ("E-05", "Калькулятор, смета и печать", "Расчёт, редактирование, PDF A4 с подписями", "Пройдено"),
        ("E-06", "Изменение цены в прайс-листе", "Смета пересчитывается, значение сохраняется", "Пройдено"),
        ("E-07", "Резервная копия и восстановление", "Данные восстанавливаются, PDF и вложения сохраняются", "Пройдено"),
        ("E-08", "Архив и возврат документа", "Документ перемещается и возвращается", "Пройдено"),
        ("E-09", "Модель IC004 и наценка 60%", "База 100 000 ₽ + 60% = 160 000 ₽", "Пройдено"),
    ],
    [1.2, 5.0, 7.3, 3.0],
    size=9.8,
    caption_text="Таблица 6 — Внешние пользовательские сценарии",
    align_center={0, 3},
)

h2("6.3. Совместимость и развёртывание")
para("Проверены запуск на Windows 10 Pro 22H2 x64, работа без установки, "
     "запуск из папки с русскими символами в пути, отсутствие сетевых "
     "запросов, сохранение данных в папке demo-data и восстановление "
     "демо-данных после удаления папки. Для показа подготовлен архив, "
     "который распаковывается и запускается файлом «Запустить показ.cmd».")
para("Ограничение: приложение предназначено для Windows; на macOS и Linux "
     "портативная сборка не проверялась. Для работы нужен только "
     "распакованный архив, установка Node.js или Electron не требуется.")

# --------------------------- 7. Тестовые примеры ---------------------------

h1("7. Тестовые примеры", page_break=True)
para("Ниже приведены ключевые тестовые примеры, по которым выполнялись "
     "проверки. Полные протоколы — в приложениях Б и В.")
table(
    ["ID", "Действие", "Ожидаемый результат", "Факт"],
    [
        ("TP-01", "Создать договор, заполнить обязательные поля, сохранить", "Создана версия, номер присвоен", "Соответствует"),
        ("TP-02", "Изменить сумму и сохранить", "Создана новая версия, старая доступна", "Соответствует"),
        ("TP-03", "Нажать «Печать / PDF»", "PDF A4 открыт и сохранён в версии", "Соответствует"),
        ("TP-04", "Ввести в поиск фамилию контрагента", "Найден нужный документ", "Соответствует"),
        ("TP-05", "Открыть «Истекают»", "Документы до 30 дней и просроченные", "Соответствует"),
        ("TP-06", "Открыть калькулятор: 10 м² × 3 700 ₽", "Итог 37 000 ₽, аванс 18 500 ₽", "Соответствует"),
        ("TP-07", "Нажать «Поставить цену» → «Нет»", "Договор не изменён", "Соответствует"),
        ("TP-08", "Изменить цену в прайсе и вернуть", "Смета пересчитывается в обе стороны", "Соответствует"),
        ("TP-09", "Экспортировать и импортировать копию", "Данные восстановлены, PDF на месте", "Соответствует"),
        ("TP-10", "Удалить демо-данные", "Примеры удалены, шаблоны и настройки сохранены", "Соответствует"),
    ],
    [1.3, 6.4, 5.8, 3.0],
    size=9.6,
    caption_text="Таблица 7 — Ключевые тестовые примеры",
    align_center={0, 3},
)

# --------------------------- 8. Результаты --------------------------------

h1("8. Результаты испытаний", page_break=True)
para("Испытания проведены 10.12.2026. Автоматические тесты выполнены на "
     "сборке 1.0.0.0; проверка PDF — на итоговых документах. Результаты "
     "сведены в таблицу.")
table(
    ["Вид проверки", "Количество", "Пройдено", "Замечания"],
    [
        ("Модульные тесты", "14", "14", "нет"),
        ("Интеграционные проверки (включая калькулятор и E2E)", "8", "8", "нет"),
        ("Визуальные и PDF-проверки", "4", "4", "нет"),
        ("Внешние приёмочные проверки", str(len(CHECKS)), str(len(CHECKS)), "нет"),
        ("Итого", str(26 + len(CHECKS)), str(26 + len(CHECKS)), "0 блокирующих"),
    ],
    [7.2, 3.0, 3.0, 3.3],
    size=10.2,
    caption_text="Таблица 8 — Сводка результатов",
    align_center={1, 2},
)
para("Дополнительно подтверждено: договор благоустройства печатается на "
     "4 страницах, ТЗ с чек-листом — на 23 страницах; PDF не содержит "
     "пустых страниц; номер договора не переносится на вторую строку; "
     "цена в калькуляторе считается в копейках без ошибок округления.")
para("Критических и высоких дефектов, открытых на момент завершения "
     "испытаний, нет. Выявленные в ходе разработки дефекты закрыты и "
     "перечислены в разделе 9.")

# ----------------------------- 9. Дефекты ---------------------------------

h1("9. Выявленные дефекты и доработки", page_break=True)
para("В ходе внутреннего тестирования и подготовки демонстрационных "
     "материалов выявлены и устранены следующие дефекты.")
table(
    ["ID", "Дефект", "Уровень", "Причина", "Решение"],
    [
        ("D-01", "Первая страница договора почти пустая", "Высокий", "Запрет разрыва больших абзацев", "Убрано ограничение, настроена печать"),
        ("D-02", "Номер договора переносится на вторую строку", "Средний", "Слишком крупный заголовок", "Уменьшен кегль длинных заголовков"),
        ("D-03", "Старый шаблон остаётся в данных", "Высокий", "Нет миграции шаблонов", "Добавлена миграция данных"),
        ("D-04", "Погрешность в расчёте цены", "Высокий", "Плавающая точка", "Переход на копейки"),
        ("D-05", "Изменение цены не сохраняется", "Высокий", "Прайс был только в коде", "Прайс в данных и IPC"),
        ("D-06", "Пустые страницы и маркеры в ТЗ", "Средний", "Ручные разрывы и TOC", "Разрывы убраны, TOC заполнен"),
        ("D-07", "Нет моделей IC и наценки 60%", "Высокий", "Каталог не был заполнен", "Добавлены 11 моделей и наценка"),
    ],
    [1.2, 4.8, 2.0, 3.4, 5.1],
    size=9.4,
    caption_text="Таблица 9 — Реестр дефектов",
    align_center={0, 2},
)
para("Все перечисленные дефекты закрыты. Повторные проверки после "
     "исправлений не выявили регрессий. Открытых дефектов критического "
     "уровня нет.")

# ----------------------------- 10. Выводы ---------------------------------

h1("10. Выводы", page_break=True)
para("Информационная система «Ритуал-Док» прошла внутреннее и внешнее "
     "тестирование. Функциональные требования ТЗ выполнены; критические "
     "проверки чек-листа пройдены; данные сохраняются локально; печать "
     "PDF, версии, вложения, архив и резервное копирование работают; "
     "калькулятор считает стоимость и переносит цены в договор только "
     "после подтверждения работника.")
para("Система рекомендуется к приёмке после подписания листа согласования "
     "и протокола внешнего тестирования. Ограничения: поддержка только "
     "Windows, отсутствие сетевого режима и многопользовательской работы; "
     "это соответствует требованиям ТЗ и условиям эксплуатации у заказчика.")
para("Результаты испытаний считать положительными. Замечаний, "
     "блокирующих приёмку, нет.")

# ------------------------------ приложения --------------------------------

h1("Приложение А. Среда и средства испытаний", page_break=True)
table(
    ["Средство / параметр", "Значение"],
    [
        ("Операционная система", "Windows 10 Pro 22H2, 10.0.19045, x64"),
        ("Среда выполнения", "Node.js 22.23.2"),
        ("Платформа приложения", "Electron 45.6.0"),
        ("Сборка", "Портативная, версия 1.0.0.0"),
        ("Хранение данных", "JSON + локальная папка PDF и вложений"),
        ("Печать", "Chromium printToPDF, A4"),
        ("Проверка PDF", "Постраничный визуальный контроль"),
        ("Тестовые данные", "7 демонстрационных документов, 9 шаблонов, 51 позиция прайса"),
        ("Дата испытаний", TEST_DATE),
    ],
    [6.2, 10.3],
    size=10.5,
    caption_text="Таблица 10 — Средства и среда",
)
para("Автоматические тесты: node test/store.test.js; test/checklist-e2e.js; "
     "test/modal-estimate-e2e.js; test/e2e-renderer.js. Проверка сборки: "
     "распаковка архива, запуск «Запустить показ.cmd», открытие реестра "
     "и вкладки «Калькулятор».")

h1("Приложение Б. Протокол внутреннего тестирования", page_break=True)
para("Протокол подтверждает выполнение модульных, интеграционных и "
     "функциональных проверок. Подписи исполнителя и руководителя "
     "практики проставляются после завершения испытаний.")
table(
    ["Проверка", "Количество", "Результат", "Подпись"],
    [
        ("Модульные тесты хранилища", "14", "Пройдено", ""),
        ("Интеграционные проверки", "8", "Пройдено", ""),
        ("Визуальные и PDF-проверки", "4", "Пройдено", ""),
        ("Итого внутренних проверок", "26", "Пройдено", ""),
    ],
    [7.3, 3.0, 3.1, 3.1],
    size=10.2,
    caption_text="Таблица 11 — Итоги внутреннего тестирования",
    align_center={1, 2},
)
signature_block("Исполнитель (студент)", "Проверил результаты внутреннего тестирования")
signature_block("Руководитель практики", "Замечания: ____________________________________________")

h1("Приложение В. Протокол внешнего тестирования", page_break=True)
para("Протокол предварительного приёмочного прогона на демонстрационных "
     "данных. Все проверки выполнены; официальные подписи проставляются "
     "при приёмке.")
ext_rows = []
for idx, (check_id, action, expected, critical) in enumerate(CHECKS, start=1):
    ext_rows.append((check_id, action, "Да" if critical else "—", "Пройдено"))
table(
    ["ID", "Проверка заказчика", "Крит.", "Результат"],
    ext_rows,
    [1.3, 11.0, 1.4, 2.8],
    size=8.8,
    caption_text="Таблица 12 — Чек-лист внешнего тестирования",
    align_center={0, 2, 3},
)
para(f"Итого: {len(CHECKS)} проверок, {CRITICAL_COUNT} критических; "
     f"пройдено {len(CHECKS)} из {len(CHECKS)}, замечаний, блокирующих приёмку, нет.")
signature_block("Представитель заказчика — ИП Булатова Д.С.",
                "Замечания: ____________________________________________")
signature_block("Руководитель практики", "Оценка: ______________________________")

h1("Приложение Г. Лист согласования", page_break=True)
para("Настоящий лист является неотъемлемой частью программы и методики "
     f"испытаний {CIPHER}. Подписанием листа стороны подтверждают "
     "согласие с результатами внутреннего и внешнего тестирования.")
table(
    ["Роль", "Фамилия, имя, отчество", "Подпись", "Дата"],
    [
        ("Разработал: студент", "", "", ""),
        ("Руководитель практики", "", "", ""),
        ("Представитель заказчика — ИП Булатова Д.С.", "", "", ""),
    ],
    [6.8, 5.3, 2.8, 1.9],
    size=10,
    caption_text="Таблица 13 — Подписи сторон",
)
para("Документ составлен в двух экземплярах, имеющих равную юридическую "
     "силу.", first_indent=Cm(1.25), before=10)
p = doc.add_paragraph()
fmt_para(p, size=11, first_indent=Cm(0), before=18, after=0, line=1.0,
         align=WD_ALIGN_PARAGRAPH.LEFT)
set_run(p.add_run("М.П. заказчика"), size=11, color=RGBColor(96, 96, 96))

doc.save(OUT)
print(f"Сохранено: {OUT}")
print(f"Абзацев: {len(doc.paragraphs)}, таблиц: {len(doc.tables)}")
