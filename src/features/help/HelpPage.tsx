import type { ReactNode } from 'react'
import { PageHeader } from '@/app/Shell'
import { StatusChip, type ExpenseStatus } from '@/components/StatusChip'
import { PRODUCT_NAME } from '@/config'
import { ROLE_HELP } from '@/features/team/labels'
import s from './help.module.css'

const STATUSES: { status: ExpenseStatus; text: string }[] = [
  {
    status: 'em_aprovacao',
    text: 'O valor passou do limite do espaço e espera um administrador aprovar. Ainda não entra em “Realizado” nem em “A pagar”.',
  },
  {
    status: 'a_pagar',
    text: 'Aprovado (ou abaixo do limite) e ainda não pago. Conta como compromisso.',
  },
  { status: 'atrasado', text: 'Está “a pagar” e a data de vencimento já passou.' },
  { status: 'pago', text: 'O pagamento foi feito. Entra em “Realizado”.' },
  {
    status: 'recusado',
    text: 'Um administrador recusou e escreveu o motivo. Quem criou pode corrigir e enviar de novo.',
  },
]

const SHORTCUTS: { keys: string; text: string }[] = [
  { keys: 'N', text: 'Novo lançamento (na tela Lançamentos, para quem pode criar).' },
  { keys: '/', text: 'Ir para a busca (na tela Lançamentos).' },
  { keys: '?', text: 'Abrir esta ajuda, de qualquer tela.' },
  { keys: 'Esc', text: 'Fechar a janela ou o painel aberto.' },
  { keys: 'Tab', text: 'Passar para o próximo campo ou botão; Shift + Tab volta.' },
]

function Topic({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className={s.topic} open={open}>
      <summary>{title}</summary>
      <div className={s.body}>{children}</div>
    </details>
  )
}

export function HelpPage() {
  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Central de ajuda"
        subtitle="Respostas rápidas sobre como usar o sistema"
      />
      <div className={s.wrap}>
        <p className={s.intro}>
          O {PRODUCT_NAME} reúne os custos de cada empresa ou negócio em um{' '}
          <strong>espaço de trabalho</strong>. Os dados de um espaço nunca aparecem em outro, e o
          que você pode fazer em cada um depende do seu perfil. Abra um assunto abaixo.
        </p>

        <Topic title="Primeiros passos" open>
          <ol>
            <li>Escolha o espaço no topo do menu lateral (ou na barra superior, no celular).</li>
            <li>
              A <strong>Visão geral</strong> mostra orçamento, realizado, a pagar e saldo, e avisa o
              que precisa de atenção.
            </li>
            <li>
              Em <strong>Lançamentos</strong> você registra e acompanha cada custo.
            </li>
            <li>
              Em <strong>Projetos</strong> você vê quanto de cada orçamento já foi usado.
            </li>
          </ol>
          <p>
            Não consegue entrar ou falta um espaço? As contas são criadas pelo proprietário da
            plataforma, e quem adiciona você a um espaço é o administrador dele.
          </p>
        </Topic>

        <Topic title="Como registrar um custo">
          <ol>
            <li>
              Vá em <strong>Lançamentos</strong> e clique em <strong>Novo lançamento</strong>.
            </li>
            <li>
              Preencha os campos marcados com <strong>*</strong> (descrição, projeto, categoria,
              valor e data).
            </li>
            <li>Em dólar, informe a cotação do dia: o sistema calcula o valor em reais.</li>
            <li>
              Para custos que se repetem, escolha a repetição (mensal, anual ou parcelado). Os
              próximos meses entram como “A pagar”.
            </li>
            <li>
              Anexe a nota ou o recibo (PDF, JPG ou PNG, até 5 MB) para manter tudo documentado.
            </li>
          </ol>
          <p>
            Se você excluir por engano, aparece um aviso com <strong>Desfazer</strong> por alguns
            segundos.
          </p>
        </Topic>

        <Topic title="O que significa cada status">
          {STATUSES.map((x) => (
            <div key={x.status} className={s.statusRow}>
              <StatusChip status={x.status} />
              <span>{x.text}</span>
            </div>
          ))}
        </Topic>

        <Topic title="Aprovações">
          <ul>
            <li>
              Lançamentos acima do limite do espaço precisam da aprovação de um administrador. O
              limite fica em <strong>Configurações › Preferências</strong>.
            </li>
            <li>Quando o espaço tem mais de um administrador, ninguém aprova o próprio pedido.</li>
            <li>
              Ao recusar, o administrador escreve o motivo. Quem criou o lançamento vê o motivo,
              corrige e reenvia.
            </li>
          </ul>
        </Topic>

        <Topic title="Perfis: o que cada pessoa pode fazer">
          {ROLE_HELP.map((r) => (
            <p key={r.role} className={s.role}>
              <strong>{r.name}.</strong> {r.text}
            </p>
          ))}
          <p>
            O perfil vale só dentro de cada espaço: você pode ser administrador em um e leitor em
            outro.
          </p>
        </Topic>

        <Topic title="Relatórios e exportação">
          <ul>
            <li>
              Em <strong>Relatórios</strong>, escolha um modelo, ajuste o período e os projetos e
              baixe em <strong>Excel</strong> ou <strong>CSV</strong>.
            </li>
            <li>
              O Excel já vem com filtros, totais e pronto para imprimir. O CSV abre direto no Excel
              brasileiro, com acentos corretos.
            </li>
            <li>
              Nas listas também há o botão <strong>Exportar</strong>, que usa os filtros da tela.
            </li>
          </ul>
        </Topic>

        <Topic title="Atalhos de teclado">
          <dl className={s.keys}>
            {SHORTCUTS.map((k) => (
              <div key={k.keys} style={{ display: 'contents' }}>
                <dt>
                  <kbd className={s.kbd}>{k.keys}</kbd>
                </dt>
                <dd>{k.text}</dd>
              </div>
            ))}
          </dl>
        </Topic>

        <Topic title="Seu perfil e a aparência">
          <ul>
            <li>
              Em <strong>Meu perfil</strong> você troca o nome, a foto e a senha, e pode sair de
              todos os aparelhos de uma vez.
            </li>
            <li>O botão de tema, no rodapé do menu, alterna entre claro, escuro e automático.</li>
            <li>
              O alfinete, ao lado do nome do sistema, fixa o menu aberto. Sem ele, o menu recolhe e
              abre quando o mouse passa por cima.
            </li>
          </ul>
        </Topic>

        <Topic title="Algo deu errado?">
          <ul>
            <li>
              Se aparecer <strong>“Tentar de novo”</strong>, clique: muitas falhas são passageiras.
            </li>
            <li>
              Se disser que você não tem permissão, o seu perfil naquele espaço não permite a ação.
              Peça a um administrador.
            </li>
            <li>
              Se a sessão expirar, entre de novo. O que você estava preenchendo em um lançamento
              fica guardado neste navegador.
            </li>
            <li>
              Persistindo o problema, avise o administrador do espaço e diga o que estava fazendo.
            </li>
          </ul>
        </Topic>

        <p className={s.foot}>
          Dica: aperte <kbd className={s.kbd}>?</kbd> em qualquer tela para voltar aqui.
        </p>
      </div>
    </>
  )
}
