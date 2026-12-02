
import './App.css'

const menuItems = [
  { icon: '⌂', label: 'Dashboard', active: true },
  { icon: '⇄', label: 'Movimentações' },
  { icon: '▣', label: 'Contas' },
  { icon: '▤', label: 'Cartões' },
  { icon: '◎', label: 'Orçamentos' },
  { icon: '◇', label: 'Metas' },
  { icon: '↗', label: 'Investimentos' },
  { icon: '▥', label: 'Relatórios' },
  { icon: '◷', label: 'Histórico' },
]

function App() {
  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">A</div>
          <div>
            <strong>Agente Financeiro</strong>
            <span>Controle inteligente</span>
          </div>
        </div>

        <div className="menu-label">MENU PRINCIPAL</div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <a
              key={item.label}
              href="#"
              className={`nav-item ${item.active ? 'active' : ''}`}
              onClick={(event) => event.preventDefault()}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">U</div>
          <div className="user-info">
            <strong>Meu perfil</strong>
            <span>Minha conta</span>
          </div>
          <span className="user-menu">•••</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Página inicial /</span>
            <strong>Dashboard</strong>
          </div>
          <div className="topbar-right">
            <span className="status-indicator"></span>
            <span>Visão geral</span>
          </div>
        </header>

        <section className="dashboard">
          <div className="welcome-section">
            <div>
              <p className="greeting">VISÃO GERAL</p>
              <h1>Seu financeiro em um só lugar.</h1>
              <p className="welcome-description">
                Acompanhe suas finanças e tenha mais controle sobre seu dinheiro.
              </p>
            </div>
            <div className="date-display">
              <span>HOJE</span>
              <strong>{new Date().toLocaleDateString('pt-BR')}</strong>
            </div>
          </div>

          <section className="summary-grid">
            <article className="summary-card">
              <div className="card-heading">
                <span>Saldo total</span>
                <span className="card-icon purple">R$</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Saldo das suas contas</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Receitas do mês</span>
                <span className="card-icon green">↗</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Total recebido no mês</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Despesas do mês</span>
                <span className="card-icon red">↘</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Total gasto no mês</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Investimentos</span>
                <span className="card-icon blue">◇</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Patrimônio investido</span>
            </article>
          </section>

          <section className="content-grid">
            <article className="panel transactions-panel">
              <div className="panel-header">
                <div>
                  <h2>Movimentações recentes</h2>
                  <p>Suas últimas receitas e despesas</p>
                </div>
                <a href="#movimentacoes">Ver todas</a>
              </div>

              <div className="empty-state">
                <div className="empty-icon">⇄</div>
                <strong>Nenhuma movimentação por enquanto</strong>
                <span>Quando você registrar movimentações, elas aparecerão aqui.</span>
              </div>
            </article>

            <article className="panel accounts-panel">
              <div className="panel-header">
                <div>
                  <h2>Minhas contas</h2>
                  <p>Resumo das suas contas bancárias</p>
                </div>
                <a href="#contas">Ver todas</a>
              </div>

              <div className="empty-state">
                <div className="empty-icon">▣</div>
                <strong>Nenhuma conta cadastrada</strong>
                <span>Cadastre uma conta para acompanhar seus saldos.</span>
              </div>
            </article>
          </section>

          <section className="bottom-grid">
            <article className="panel">
              <div className="panel-header">
                <div>
                  <h2>Orçamentos</h2>
                  <p>Acompanhe seus limites de gastos</p>
                </div>
                <a href="#orcamentos">Ver todos</a>
              </div>
              <div className="simple-empty">
                Seus orçamentos aparecerão aqui.
              </div>
            </article>

            <article className="panel">
              <div className="panel-header">
                <div>
                  <h2>Metas financeiras</h2>
                  <p>Acompanhe seu progresso</p>
                </div>
                <a href="#metas">Ver todas</a>
              </div>
              <div className="simple-empty">
                Suas metas aparecerão aqui.
              </div>
            </article>
          </section>

          <footer className="footer">
            Agente Financeiro · Controle suas finanças com inteligência.
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App
