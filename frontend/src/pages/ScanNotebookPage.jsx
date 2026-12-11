import { useEffect, useRef, useState } from 'react'
import { Button, Field, Icon, PageHeading } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

const exampleRows = [
  { name: 'Jane Njeri', amount: '1800' },
  { name: 'Ali Hassan', amount: '950' },
]

export default function ScanNotebookPage() {
  const { saveCustomer, saveSale, setMutationError, setPage, notify, t } = useDuka()
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [rows, setRows] = useState([])
  const [step, setStep] = useState(0)
  const [importing, setImporting] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function handleFile(event) {
    const selected = event.target.files?.[0]
    if (!selected) return
    setFile(selected)
    if (selected.type.startsWith('image/')) setPreviewUrl(URL.createObjectURL(selected))
    setRows(exampleRows.map((row) => ({ ...row })))
    setStep(1)
  }

  function updateRow(index, key, value) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row))
  }

  function addRow() {
    setRows((current) => [...current, { name: '', amount: '' }])
  }

  async function importRows() {
    const validRows = rows.filter((row) => row.name.trim() && Number(row.amount) > 0)
    if (!validRows.length) return
    setImporting(true)
    setMutationError('')
    try {
      for (const row of validRows) {
        const customerId = await saveCustomer({ name: row.name.trim(), phone: '', notes: t('Added from notebook scan') })
        await saveSale({ customerId, items: t('Existing notebook balance'), amount: Number(row.amount), dueDate: '' })
      }
      setPage('customers')
      notify(t(validRows.length === 1 ? '{{count}} notebook entry added.' : '{{count}} notebook entries added.', { count: validRows.length }))
    } catch (error) {
      setMutationError(error.message)
    } finally {
      setImporting(false)
    }
  }

  return <>
    <PageHeading eyebrow="BRING YOUR RECORDS ALONG" title="Scan my notebook" description="Move your paper records into DukaDeni, one step at a time." />
    <div className="steps-indicator">{['Take a photo', 'Check details', 'Confirm'].map((label, index) => <div className={`step-item ${step >= index ? 'step-active' : ''} ${step > index ? 'step-complete' : ''}`} key={label}><span>{step > index ? <Icon name="check" size={15} /> : index + 1}</span><strong>{t(label)}</strong>{index < 2 && <i />}</div>)}</div>
    {!file ? <section className="panel notebook-upload-panel"><div className="upload-illustration"><Icon name="camera" size={31} /></div><h2>{t('Take a clear photo of your notebook')}</h2><p>{t('Make sure the names and amounts are easy to read. You can also choose a photo you’ve already taken.')}</p><input ref={inputRef} type="file" accept="image/*" capture="environment" onChange={handleFile} hidden /><Button onClick={() => inputRef.current?.click()}><Icon name="camera" size={18} />{t('Take or choose a photo')}</Button><small>{t('JPG or PNG · Up to 10 MB')}</small></section>
      : <section className="notebook-workspace">
        <article className="panel notebook-photo-panel"><div className="panel-heading"><div><h2>{t('Your notebook photo')}</h2><p>{file.name}</p></div><button className="text-link" onClick={() => { setFile(null); setPreviewUrl(''); setRows([]); setStep(0) }}>{t('Choose another')}</button></div><div className="notebook-preview">{previewUrl ? <img src={previewUrl} alt={t('Uploaded notebook')} /> : <span><Icon name="camera" size={29} />{t('Photo preview')}</span>}</div><div className="notebook-preview-note"><Icon name="alert" size={16} /><span>{t('This preview uses example text. Automatic handwriting reading is not connected yet.')}</span></div></article>
        <article className="panel notebook-results-panel"><div className="panel-heading"><div><h2>{t('Check the details')}</h2><p>{t('Correct each name and amount before saving.')}</p></div><span className="result-count">{t('{{count}} entries', { count: rows.length })}</span></div><div className="notebook-rows">{rows.map((row, index) => <div className="notebook-entry" key={index}><span className="entry-number">{String(index + 1).padStart(2, '0')}</span><Field label="Customer name"><input value={row.name} onChange={(event) => updateRow(index, 'name', event.target.value)} placeholder={t('Customer name')} /></Field><Field label="Amount owed (KES)"><input type="number" min="1" value={row.amount} onChange={(event) => updateRow(index, 'amount', event.target.value)} placeholder="0" /></Field></div>)}</div><button className="add-notebook-row" onClick={addRow} disabled={importing}><Icon name="plus" size={16} />{t('Add another entry')}</button><div className="notebook-total"><span>{t('Total to add')}</span><strong>{formatMoney(rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0))}</strong></div><Button className="notebook-confirm" onClick={importRows} disabled={importing || !rows.some((row) => row.name.trim() && Number(row.amount) > 0)}><Icon name="check" size={17} />{t(importing ? 'Saving…' : 'Add all to DukaDeni')}</Button></article>
      </section>}
    <div className="info-note"><Icon name="alert" size={17} /><span>{t('Check every name and amount carefully. These example entries are saved to this browser, not read from your photo.')}</span></div>
  </>
}
