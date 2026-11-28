"""Regenerate only synthetic P25 bank fixtures in this directory."""
import csv
from datetime import date
from io import StringIO
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
CSV = "Tip Data Cont Moneda Suma Referinta Descriere Sold Platitor IBAN".split()
XLSX = ["Data", "Debit", "Credit", "Referinta", "ID bancar", "Descriere", "Platitor", "IBAN", "Sold"]
IBAN = "RO49ZZZZ0000000000000001"


def csv_file(name, start, end, opening, closing, lines, code="P25-DEMO-CSV", header=CSV):
    buf = StringIO(newline="")
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerow(["OPEN", start, code, "RON", "", "", "", opening, "", ""])
    for day, amount, reference, description, balance, payer, iban in lines:
        writer.writerow(["TX", day, code, "RON", amount, reference, description, balance, payer, iban])
    writer.writerow(["CLOSE", end, code, "RON", "", "", "", closing, "", ""])
    (ROOT / name).write_bytes(buf.getvalue().encode("utf-8"))


def xlsx_file(name, start, end, opening, closing, lines, formula=False, oversized=False):
    def sheet(rows, add_formula=False):
        cells = []
        for i, row in enumerate(rows, 1):
            serialized = []
            for j, value in enumerate(row):
                if value != "":
                    address = chr(65 + j) + str(i)
                    serialized.append(f'<c r="{address}" t="inlineStr"><is><t>{escape(value)}</t></is></c>')
            if add_formula and i == 2:
                serialized.append('<c r="I2"><f>1+1</f><v>2</v></c>')
            cells.append(f'<row r="{i}">' + "".join(serialized) + "</row>")
        return '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + "".join(cells) + '</sheetData></worksheet>'

    types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    types += '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    types += '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    types += ''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in (1, 2))
    types += '</Types>'
    ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    rel_ns = "http://schemas.openxmlformats.org/package/2006/relationships"
    files = {
        "[Content_Types].xml": types,
        "_rels/.rels": f'<Relationships xmlns="{rel_ns}"><Relationship Id="rId1" Type="{ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        "xl/workbook.xml": f'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{ns}"><sheets><sheet name="Extras" sheetId="1" r:id="rId1"/><sheet name="Tranzacții" sheetId="2" r:id="rId2"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": f'<Relationships xmlns="{rel_ns}">' + ''.join(
            f'<Relationship Id="rId{i}" Type="{ns}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in (1, 2)) + "</Relationships>",
        "xl/worksheets/sheet1.xml": sheet([
            ["Profil", "P25-XLSX-1"], ["Cont", "P25-DEMO-XLSX"], ["Moneda", "RON"], ["Inceput", start],
            ["Sfarsit", end], ["Sold initial", opening], ["Sold final", closing],
        ]),
        "xl/worksheets/sheet2.xml": sheet([XLSX, *lines], formula),
    }
    if oversized:
        files["xl/styles.xml"] = " " * (2 * 1024 * 1024 + 1)
    with ZipFile(ROOT / name, "w", compression=ZIP_DEFLATED) as archive:
        for path, content in files.items():
            item = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
            item.compress_type = ZIP_DEFLATED
            archive.writestr(item, content.encode("utf-8"))


jan_csv = [
    ["2026-01-08", "120.00", "CH-A", "Chiriaș A, plata parțială", "1120.00", "Plătitor sintetic A", IBAN],
    ["2026-01-21", "180.00", "", 'Avans pentru apartamentul sintetizat "B"', "1300.00", "Plătitor sintetic B", IBAN],
    ["2026-01-25", "-50.00", "UTIL", "Serviciu sintetic\nLinie de referință", "1250.00", "", ""],
]
feb_csv = [
    ["2026-02-03", "230.00", "FEB+MAR", "Plată declarată pentru mai multe luni", "1480.00", "Plătitor sintetic C", IBAN],
    ["2026-02-19", "-80.00", "CHELT-2", "Cheltuială sintetică", "1400.00", "", ""],
]
mar_csv = [
    ["2026-03-05", "300.00", "SUPRA", "Supraplată de verificat în etapa următoare", "1700.00", "Plătitor sintetic A", IBAN],
    ["2026-03-17", "-100.00", "RETUR", "Transfer returnat", "1600.00", "", ""],
]
jan_xlsx = [
    ["2026-01-05", "", "200.00", "AC", "P25-0001", "Două încasări legitime identice", "Plătitor sintetic D", IBAN, "1200.00"],
    ["2026-01-05", "", "200.00", "AC", "P25-0002", "Două încasări legitime identice", "Plătitor sintetic D", IBAN, "1400.00"],
    ["2026-01-25", "50.00", "", "SERV", "P25-0003", "Utilități & servicii", "", "", "1350.00"],
]
feb_xlsx = [
    ["2026-02-03", "", "75.00", "", "P25-0004", "Încasare fără referință", "Plătitor sintetic E", IBAN, "1425.00"],
    ["2026-02-18", "25.00", "", "RET-01", "P25-0005", "Transfer returnat", "", "", "1400.00"],
]
mar_xlsx = [
    ["2026-03-03", "", "260.00", "MAR+APR", "P25-0006", "Plată pentru mai multe luni", "Plătitor sintetic F", IBAN, "1660.00"],
    ["2026-03-25", "60.00", "", "SERV", "P25-0007", "Cheltuială sintetică", "", "", "1600.00"],
]
for month, end, start_balance, final, lines in [
    (1, 31, "1000.00", "1250.00", jan_csv), (2, 28, "1250.00", "1400.00", feb_csv), (3, 31, "1400.00", "1600.00", mar_csv),
]:
    csv_file(f"2026-{month:02}.csv", str(date(2026, month, 1)), str(date(2026, month, end)), start_balance, final, lines)
for month, end, start_balance, final, lines in [
    (1, 31, "1000.00", "1350.00", jan_xlsx), (2, 28, "1350.00", "1400.00", feb_xlsx), (3, 31, "1400.00", "1600.00", mar_xlsx),
]:
    xlsx_file(f"2026-{month:02}.xlsx", str(date(2026, month, 1)), str(date(2026, month, end)), start_balance, final, lines)

csv_file("suprapunere.csv", "2026-01-20", "2026-02-10", "1120.00", "1480.00", jan_csv[1:] + feb_csv[:1])
csv_file("fara-legatura.csv", "2026-01-20", "2026-02-10", "", "1480.00", jan_csv[1:] + feb_csv[:1])
csv_file("istoric-contradictoriu.csv", "2026-01-20", "2026-02-10", "1120.00", "1300.00", jan_csv[1:2])
xlsx_file("suprapunere.xlsx", "2026-01-20", "2026-02-10", "1400.00", "1425.00", jan_xlsx[2:] + feb_xlsx[:1])
xlsx_file("acelasi-inceput.xlsx", "2026-01-01", "2026-01-31", "1000.00", "1350.00",
          [[*jan_xlsx[0][:5], "Descriere secundară dintr-un nou export", *jan_xlsx[0][6:]], *jan_xlsx[1:]])
xlsx_file("id-conflictual.xlsx", "2026-01-01", "2026-01-31", "1000.00", "1350.00",
          [[*jan_xlsx[0][:2], "201.00", *jan_xlsx[0][3:8], "1201.00"],
           [*jan_xlsx[1][:2], "199.00", *jan_xlsx[1][3:]], jan_xlsx[2]])
csv_file("un-ban.csv", "2026-01-01", "2026-01-31", "1000.00", "1250.01", jan_csv)
csv_file("fara-solduri.csv", "2026-04-01", "2026-04-30", "", "",
         [["2026-04-02", "50.00", "", "Solduri lipsă", "", "Plătitor sintetic B", IBAN]])
csv_file("legitime-identice.csv", "2026-05-01", "2026-05-31", "1600.00", "1700.00",
         [["2026-05-02", "50.00", "", "Plată legitimă", "", "Plătitor sintetic B", IBAN]] * 2)
csv_file("consecutiv-contradictoriu.csv", "2026-02-01", "2026-02-28", "1400.00", "1400.00", [])
csv_file("invalid.csv", "2026-01-01", "2026-01-31", "", "", [], header=["Coloane greșite"])
(ROOT / "problematic.csv").write_bytes(b'"sir neinchis')
(ROOT / "invalid.xlsx").write_bytes(b"Acesta nu este un registru XLSX.")
xlsx_file("problematic.xlsx", "2026-01-01", "2026-01-31", "1000.00", "1350.00", jan_xlsx, formula=True)
xlsx_file("arhiva-dimensiune.xlsx", "2026-01-01", "2026-01-31", "1000.00", "1350.00", jan_xlsx, oversized=True)
