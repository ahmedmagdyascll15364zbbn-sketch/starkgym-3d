/**
 * StarkGym Free Google Sheets Gateway (Google Apps Script Web App)
 * Zero cost, no credit card needed!
 *
 * Setup (2 minutes):
 * 1. Open your Google Sheet:
 *    https://docs.google.com/spreadsheets/d/11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc/edit
 * 2. Go to Extensions -> Apps Script.
 * 3. Paste this entire file and save.
 * 4. Change GATEWAY_TOKEN below to any secret string you invent.
 * 5. Click Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Copy the Web App URL into Vercel Environment Variables:
 *      - GOOGLE_SHEETS_GATEWAY_URL = <Web App URL>
 *      - GOOGLE_SHEETS_GATEWAY_TOKEN = <same GATEWAY_TOKEN>
 *      - GOOGLE_SHEETS_SPREADSHEET_ID = 11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc
 */

const GATEWAY_TOKEN = 'CHANGE_ME_TO_A_STRONG_SECRET'
const BACKUPS_META_KEY = '__starkgym_backups_meta__'

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  )
}

function getSheet(ss, tabName, headers) {
  let sheet = ss.getSheetByName(tabName)
  if (!sheet) {
    sheet = ss.insertSheet(tabName)
    if (headers && headers.length) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    }
  }
  return sheet
}

function readTabRows(ss, tabName) {
  const sheet = ss.getSheetByName(tabName)
  if (!sheet) return []
  const values = sheet.getDataRange().getValues()
  if (values.length < 2) return []
  const headers = values[0].map((h) => String(h))
  const rows = []
  for (let i = 1; i < values.length; i++) {
    const obj = {}
    for (let j = 0; j < headers.length; j++) {
      const val = values[i][j]
      obj[headers[j]] = val === null || val === undefined ? '' : String(val)
    }
    rows.push(obj)
  }
  return rows
}

function writeTabRows(ss, tabName, headers, rows) {
  const sheet = getSheet(ss, tabName, headers)
  sheet.clearContents()
  const hdrs = headers && headers.length ? headers : rows[0] ? Object.keys(rows[0]) : []
  if (!hdrs.length) return
  const matrix = [hdrs]
  for (const r of rows || []) {
    matrix.push(hdrs.map((h) => (r[h] === null || r[h] === undefined ? '' : String(r[h]))))
  }
  sheet.getRange(1, 1, matrix.length, hdrs.length).setValues(matrix)
}

function appendTabRow(ss, tabName, headers, row) {
  const sheet = getSheet(ss, tabName, headers)
  let hdrs = headers && headers.length ? headers : []
  const lastCol = sheet.getLastColumn()
  if (lastCol > 0) {
    hdrs = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h))
  } else if (hdrs.length) {
    sheet.getRange(1, 1, 1, hdrs.length).setValues([hdrs])
  } else {
    hdrs = Object.keys(row || {})
    sheet.getRange(1, 1, 1, hdrs.length).setValues([hdrs])
  }
  const values = hdrs.map((h) => (row[h] === null || row[h] === undefined ? '' : String(row[h])))
  sheet.appendRow(values)
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}')
    const authHeader = (body.token || '').trim()
    // Note: Apps Script Web Apps do not always expose Authorization header to doPost,
    // so token is checked via query parameter `?token=` or `body.token` when provided.
    const paramToken = e.parameter && e.parameter.token ? String(e.parameter.token).trim() : ''
    if (GATEWAY_TOKEN && GATEWAY_TOKEN !== 'CHANGE_ME_TO_A_STRONG_SECRET') {
      if (authHeader !== GATEWAY_TOKEN && paramToken !== GATEWAY_TOKEN) {
        return jsonOut({ error: 'Unauthorized' })
      }
    }

    const ss = SpreadsheetApp.openById(
      body.spreadsheetId || '11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc',
    )
    const action = body.action

    if (action === 'readTab') {
      return jsonOut({ rows: readTabRows(ss, body.tabName) })
    }
    if (action === 'writeTab') {
      writeTabRows(ss, body.tabName, body.headers || [], body.rows || [])
      return jsonOut({ ok: true })
    }
    if (action === 'appendRow') {
      appendTabRow(ss, body.tabName, body.headers || [], body.row || {})
      return jsonOut({ ok: true })
    }
    if (action === 'deleteTab') {
      const sh = ss.getSheetByName(body.tabName)
      if (sh) ss.deleteSheet(sh)
      return jsonOut({ ok: true })
    }
    if (action === 'ensureTabs') {
      const created = []
      const existing = []
      const tabs = body.tabs || {}
      for (const name of Object.keys(tabs)) {
        if (ss.getSheetByName(name)) existing.push(name)
        else {
          getSheet(ss, name, tabs[name])
          created.push(name)
        }
      }
      return jsonOut({ created, existing })
    }
    if (action === 'listBackups') {
      const raw = PropertiesService.getScriptProperties().getProperty(BACKUPS_META_KEY)
      return jsonOut({ backups: raw ? JSON.parse(raw) : [] })
    }
    if (action === 'saveBackupsMeta') {
      PropertiesService.getScriptProperties().setProperty(
        BACKUPS_META_KEY,
        JSON.stringify(body.backups || []),
      )
      return jsonOut({ ok: true })
    }

    return jsonOut({ error: 'Unknown action: ' + action })
  } catch (err) {
    return jsonOut({ error: String(err) })
  }
}
