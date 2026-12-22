import { Children, cloneElement, isValidElement } from 'react'
import { Copy } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const supported = /^(?:js|javascript|jsx|ts|typescript|tsx|json|python|py|sql|bash|sh|shell|yaml|yml)$/i
const token = /("(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\/\/[^\n]*|#[^\n]*|--[^\n]*|\b(?:\d+(?:\.\d+)?|true|false|null|None|import|from|export|class|const|let|var|function|def|return|async|await|if|else|elif|for|while|try|except|raise|throw|new|select|with|insert|into|update|delete|where|join|group|order|limit)\b)/gi
const loadingPlugins = [remarkGfm]

function highlight(source) {
  return source.split(token).map((part, index) => {
    if (index % 2 === 0) return part
    const type = /^["']/.test(part) ? 'string' : /^(\/\/|#|--)/.test(part) ? 'comment'
      : /^\d/.test(part) ? 'number' : 'keyword'
    return <span key={index} className={'code-' + type}>{part}</span>
  })
}

export default function AnswerMarkdown({ answer, copy, citationButton }) {
  function cite(children) {
    if (!citationButton) return children
    return Children.map(children, child => {
      if (typeof child === 'string') {
        return child.split(/(\[source:\d+\])/).map((part, index) => {
          const match = /^\[source:(\d+)\]$/.exec(part)
          return match ? citationButton(Number(match[1]) - 1, index) : part
        })
      }
      if (isValidElement(child) && typeof child.type === 'string' && ['em', 'strong', 'del'].includes(child.type)) {
        return cloneElement(child, {}, cite(child.props.children))
      }
      return child
    })
  }

  return <Markdown remarkPlugins={loadingPlugins} skipHtml disallowedElements={['img', 'a']} unwrapDisallowed
    components={{
      p({ children }) { return <p>{cite(children)}</p> },
      li({ children }) { return <li>{cite(children)}</li> },
      pre({ children }) {
        const [code] = Children.toArray(children)
        const language = isValidElement(code) ? code.props.className?.match(/^language-([\w+-]+)$/)?.[1] : undefined
        const source = (isValidElement(code) ? String(code.props.children ?? '') : String(code ?? '')).replace(/\n$/, '')
        return <div className="answer-code">
          <div className="code-header"><span>{language || 'Code'}</span>
            <button type="button" className="button text-button" onClick={() => copy(source, 'Code copied.')}><Copy size={14} /> Copy code</button>
          </div>
          <pre><code>{language && supported.test(language) ? highlight(source) : source}</code></pre>
        </div>
      },
      table({ children }) {
        return <div className="answer-table" tabIndex={0} role="region" aria-label="Answer table"><table>{children}</table></div>
      },
    }}>{answer}</Markdown>
}
