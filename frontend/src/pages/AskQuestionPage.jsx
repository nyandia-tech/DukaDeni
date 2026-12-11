import { useState } from 'react'
import { Avatar, Button, Icon, PageHeading } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

function answerQuestion(question, customers, payments, t) {
  const normalized = question.toLowerCase()
  if (normalized.includes('most') || normalized.includes('owe') || normalized.includes('nani') || normalized.includes('zaidi') || normalized.includes('deni')) {
    const top = [...customers].sort((a, b) => b.balance - a.balance).slice(0, 3)
    return { text: t(top.length ? 'Here are the customers who owe you the most right now.' : 'No customers have a balance at the moment.'), customers: top }
  }
  if (normalized.includes('late') || normalized.includes('overdue') || normalized.includes('remind') || normalized.includes('chelew') || normalized.includes('kumbush')) {
    const late = customers.filter((customer) => customer.lateDays > 0 && customer.balance > 0)
    return { text: late.length ? t(late.length === 1 ? '{{count}} customer is late. These are the ones to check in with.' : '{{count}} customers are late. These are the ones to check in with.', { count: late.length }) : t('Good news — no customers are late right now.'), customers: late.slice(0, 3) }
  }
  if (normalized.includes('collect') || normalized.includes('payment') || normalized.includes('paid') || normalized.includes('lipa') || normalized.includes('malipo') || normalized.includes('kusany')) {
    const confirmedPayments = payments.filter((payment) => !payment.status || payment.status === 'confirmed')
    return { text: t('You have recorded {{amount}} in repayments so far.', { amount: formatMoney(confirmedPayments.reduce((sum, payment) => sum + payment.amount, 0)) }), customers: [] }
  }
  return { text: t('I can help you find who owes the most, who is late, or how much you have collected. Try asking one of those.'), customers: [] }
}

export default function AskQuestionPage() {
  const { customers, payments, t } = useDuka()
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState(null)
  const suggestions = ['Who owes me the most?', 'Who is late with payment?', 'How much have I collected?']

  function ask(value = question) {
    if (!value.trim()) return
    setQuestion(value)
    setAnswer({ question: value, ...answerQuestion(value, customers, payments, t) })
  }

  return <>
    <PageHeading eyebrow="YOUR SHOP HELPER" title="Ask a question" description="Ask in everyday words. We’ll help you find the answer." />
    <section className="question-layout">
      <div className="question-chat panel">
        <div className="chat-welcome"><span className="assistant-avatar"><Icon name="spark" size={21} /></span><div><strong>{t('Hi! What would you like to know?')}</strong><p>{t('Ask me about your customers, credit or repayments.')}</p></div></div>
        {answer && <div className="chat-exchange"><div className="chat-question"><span>{answer.question}</span></div><div className="chat-answer"><span className="assistant-avatar small-assistant"><Icon name="spark" size={16} /></span><div><p>{answer.text}</p>{answer.customers.length > 0 && <div className="answer-customer-list">{answer.customers.map((customer) => <div className="answer-customer-row" key={customer.id}><Avatar customer={customer} size="avatar-small" /><strong>{customer.name}</strong><span>{formatMoney(customer.balance)}</span></div>)}</div>}</div></div></div>}
        <div className="suggested-questions"><span>{t('TRY ASKING')}</span>{suggestions.map((item) => <button key={item} onClick={() => ask(t(item))}>{t(item)}<Icon name="arrow" size={14} /></button>)}</div>
        <form className="question-input-row" onSubmit={(event) => { event.preventDefault(); ask() }}><input placeholder={t('Type a question about your shop…')} value={question} onChange={(event) => setQuestion(event.target.value)} aria-label={t('Ask about your shop')} /><button type="button" className="icon-button voice-button" title={t('Voice questions are not connected yet')} onClick={() => setQuestion((value) => value || t('Who owes me the most?'))}><Icon name="mic" size={19} /></button><Button type="submit" disabled={!question.trim()}><Icon name="arrow" size={18} /><span>{t('Ask')}</span></Button></form>
        <small className="question-data-note"><Icon name="check" size={13} />{t('Answers use the customer and payment records saved in this browser.')}</small>
      </div>
      <aside className="question-aside"><span className="question-aside-icon"><Icon name="spark" size={21} /></span><h2>{t('Like asking a helpful neighbour')}</h2><p>{t('No complicated words needed. Ask what you’d normally ask while checking your notebook.')}</p><div className="question-sample"><span>“</span><p>{t('Who owes me the most this week?')}</p></div><div className="question-sample"><span>“</span><p>{t('Who should I remind today?')}</p></div></aside>
    </section>
  </>
}
