import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Outlet, Route, Routes } from "react-router";

import type { Api } from "../api/client.ts";
import { Devices } from "./account/Devices.tsx";
import { Factor } from "./account/Factor.tsx";
import { Invitation } from "./account/Invitation.tsx";
import { ForgotPassword, ResetPassword, Verify } from "./account/MailLinks.tsx";
import { NamePage, PasswordPage, ProfileFrame } from "./account/ProfilePage.tsx";
import { SignIn } from "./account/SignIn.tsx";
import { SignUp } from "./account/SignUp.tsx";
import { VisibilityPage } from "./account/VisibilityPage.tsx";
import { AccountsPage } from "./admin/AccountsPage.tsx";
import { AdminFrame } from "./admin/AdminFrame.tsx";
import { AllInvitationsPage } from "./admin/AllInvitationsPage.tsx";
import { ModelsPage } from "./admin/ModelsPage.tsx";
import { StatePage } from "./admin/StatePage.tsx";
import { ServicesProvider } from "./context.tsx";
import { CircuitsPage } from "./circuits/CircuitsPage.tsx";
import { LiveRegions } from "./parts/Live.tsx";
import { BudgetPage } from "./enrollment/BudgetPage.tsx";
import { EnrollmentsPage } from "./enrollment/EnrollmentsPage.tsx";
import { HistoryPage } from "./history/HistoryPage.tsx";
import { Home } from "./Home.tsx";
import { Frame, OpenFrame } from "./layout/Header.tsx";
import { LeaguePage } from "./league/LeaguePage.tsx";
import { Moved, OldDiscover } from "./layout/Moved.tsx";
import { NotFound } from "./layout/NotFound.tsx";
import { InvitationsPage } from "./manage/InvitationsPage.tsx";
import { ManageFrame } from "./manage/ManageFrame.tsx";
import { PeoplePage } from "./manage/PeoplePage.tsx";
import { SectionPage, SectionsPage } from "./manage/SectionPages.tsx";
import { SettingsPage } from "./manage/SettingsPage.tsx";
import { NoticesPage } from "./notices/NoticesPage.tsx";
import { EditRacePage, NewRacePage } from "./race/CustomRacePage.tsx";
import { RacePage } from "./race/RacePage.tsx";
import { RefundsPage } from "./refunds/RefundsPage.tsx";
import { ResultsPage } from "./results/ResultsPage.tsx";
import { DiscoverPage } from "./scoring/DiscoverPage.tsx";
import { ReviewsPage } from "./scoring/ReviewsPage.tsx";
import { ScoringPage } from "./scoring/ScoringPage.tsx";
import { SeasonPage } from "./season/SeasonPage.tsx";
import { InTeam, Leading, SignedIn } from "./session.tsx";
import { StatisticsPage } from "./statistics/StatisticsPage.tsx";
import { TeamPage } from "./team/TeamPage.tsx";
import { AccessLog } from "./vault/AccessLog.tsx";
import { SafetyPage } from "./vault/SafetyPage.tsx";
import { Shares } from "./vault/Shares.tsx";
import { VaultFrame, VaultPage } from "./vault/VaultPage.tsx";
import { VaultProvider } from "./vault/VaultProvider.tsx";

/** Every page and its address. Mails and calendar feeds link to some of them. */
export function App({ api, client }: { api: Api; client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <ServicesProvider api={api}>
        <LiveRegions>
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3"
          >
            Saltar para o conteúdo
          </a>
          <Routes>
            <Route element={<OpenFrame />}>
              <Route path="/entrar" element={<SignIn />} />
              <Route path="/criar-conta" element={<SignUp />} />
              <Route path="/confirmar" element={<Verify />} />
              <Route path="/recuperar" element={<ForgotPassword />} />
              <Route path="/nova-palavra-passe" element={<ResetPassword />} />
              <Route path="/convite" element={<Invitation />} />
            </Route>
            <Route element={<SignedIn />}>
              <Route
                element={
                  <VaultProvider>
                    <Outlet />
                  </VaultProvider>
                }
              >
                <Route element={<Frame />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/conta" element={<Moved to="/perfil" />} />
                  <Route path="/perfil" element={<ProfileFrame />}>
                    <Route index element={<NamePage />} />
                    <Route path="visibilidade" element={<VisibilityPage />} />
                    <Route path="palavra-passe" element={<PasswordPage />} />
                    <Route path="segundo-fator" element={<Factor />} />
                    <Route path="dispositivos" element={<Devices />} />
                  </Route>
                  <Route path="/cofre" element={<VaultFrame />}>
                    <Route index element={<VaultPage />} />
                    <Route path="partilhas" element={<Shares />} />
                    <Route path="registo" element={<AccessLog />} />
                    <Route path="seguranca" element={<SafetyPage />} />
                  </Route>
                  <Route path="/administracao" element={<AdminFrame />}>
                    <Route index element={<AccountsPage />} />
                    <Route path="convites" element={<AllInvitationsPage />} />
                    <Route path="modelos" element={<ModelsPage />} />
                    <Route path="estado" element={<StatePage />} />
                  </Route>
                  <Route path="/avisos" element={<NoticesPage />} />
                  <Route path="/equipas/:team" element={<InTeam />}>
                    <Route index element={<SeasonPage />} />
                    <Route path="liga" element={<LeaguePage />} />
                    <Route path="circuitos" element={<CircuitsPage />} />
                    <Route path="estatisticas" element={<StatisticsPage />} />
                    <Route path="membros" element={<TeamPage />} />
                    <Route path="provas/:race" element={<RacePage />} />
                    <Route path="provas/:race/resultados" element={<ResultsPage />} />
                    <Route path="descobrir" element={<OldDiscover />} />
                    <Route path="pontuacao" element={<Moved to="../gerir/criterios" />} />
                    <Route path="orcamento" element={<Moved to="../gerir/orcamento" />} />
                    <Route path="reembolsos" element={<Moved to="../gerir/reembolsos" />} />
                    <Route path="historico" element={<Moved to="../gerir/historico" />} />
                  </Route>
                  <Route path="/equipas/:team" element={<InTeam admins />}>
                    <Route path="provas/:race/editar" element={<EditRacePage />} />
                  </Route>
                  <Route path="/equipas/:team" element={<Leading />}>
                    <Route path="provas/nova" element={<NewRacePage />} />
                    <Route path="provas/:race/inscricoes" element={<EnrollmentsPage />} />
                    <Route path="gerir" element={<ManageFrame />}>
                      <Route index element={<Moved to="provas" />} />
                      <Route path="provas" element={<DiscoverPage />} />
                      <Route path="provas/proxima-epoca" element={<ReviewsPage />} />
                      <Route path="criterios" element={<ScoringPage />} />
                      <Route path="seccoes" element={<SectionsPage />} />
                      <Route path="seccoes/:section" element={<SectionPage />} />
                      <Route path="convites" element={<InvitationsPage />} />
                      <Route path="orcamento" element={<BudgetPage />} />
                      <Route element={<InTeam admins />}>
                        <Route path="pessoas" element={<PeoplePage />} />
                        <Route path="reembolsos" element={<RefundsPage />} />
                        <Route path="historico" element={<HistoryPage />} />
                        <Route path="definicoes" element={<SettingsPage />} />
                      </Route>
                    </Route>
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </LiveRegions>
      </ServicesProvider>
    </QueryClientProvider>
  );
}
