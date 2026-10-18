import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { SandboxProvider } from "@/contexts/SandboxContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import WrittenHomeworkRoute from "@/components/WrittenHomeworkRoute";
import { HomeworkConsentProvider } from "@/contexts/HomeworkConsentContext";
import AIConsentRequiredRoute from "@/components/AIConsentRequiredRoute";
import SandboxEmbedBootstrap from "@/components/sandbox/SandboxEmbedBootstrap";
import { isSandboxEmbed } from "@/integrations/supabase/sandboxEmbed";
import AccesLimite from "@/pages/eleve/AccesLimite";

import Index from "@/pages/Index";
import Legal from "@/pages/Legal";
import ResetPassword from "@/pages/ResetPassword";
import NotFound from "@/pages/NotFound";
import Unsubscribe from "@/pages/Unsubscribe";

import LoginEleve from "@/pages/auth/LoginEleve";
import LoginFormateur from "@/pages/auth/LoginFormateur";
// LoginAdmin removed — no admin dashboard exists yet

import FormateurLayout from "@/layouts/FormateurLayout";
import FormateurDashboard from "@/pages/formateur/Dashboard";
import FormateurDashboardV2 from "@/pages/formateur/DashboardV2";
import MonitoringPage from "@/pages/formateur/MonitoringPage";
import GroupesPage from "@/pages/formateur/Groupes";
import SeancesPage from "@/pages/formateur/Seances";
import SessionPilot from "@/pages/formateur/SessionPilot";
import SessionBilan from "@/pages/formateur/SessionBilan";
import SequenceBuilder from "@/pages/formateur/SequenceBuilder";
import ExercicesPage from "@/pages/formateur/ExercicesPage";
import InterventionRapidePage from "@/pages/formateur/InterventionRapidePage";
import SuiviDirectClasse from "@/pages/formateur/SuiviDirectClasse";
import BibliothequeInterventions from "@/pages/formateur/BibliothequeInterventions";

import EleveLayout from "@/layouts/EleveLayout";
import EleveDashboard from "@/pages/eleve/Dashboard";
import EleveDevoirs from "@/pages/eleve/Devoirs";
import DevoirPassation from "@/pages/eleve/DevoirPassation";
import CarnetMots from "@/pages/eleve/CarnetMots";
import EleveProgression from "@/pages/eleve/Progression";
import EleveProfil from "@/pages/eleve/Profil";
import MaSeance from "@/pages/eleve/MaSeance";
import MesSeances from "@/pages/eleve/MesSeances";
import S01InteractiveExercises from "@/pages/eleve/S01InteractiveExercises";
import SeanceApprenant from "@/pages/eleve/SeanceApprenant";

import BilanSeance from "@/pages/eleve/BilanSeance";
import BilanFinSeance from "@/pages/eleve/BilanFinSeance";
import BilanTestPassation from "@/pages/eleve/BilanTestPassation";
import BilanDevoirs from "@/pages/eleve/BilanDevoirs";
import EleveDetail from "@/pages/formateur/EleveDetail";
import TestsEntreePage from "@/pages/formateur/TestsEntree";
import ImportProgramme from "@/pages/formateur/ImportProgramme";
import Parametres from "@/pages/formateur/Parametres";
import ParcoursPage from "@/pages/formateur/ParcoursPage";
import ParcoursDetail from "@/pages/formateur/ParcoursDetail";
import SessionDocumentsPage from "@/pages/formateur/SessionDocumentsPage";
import RapportsPage from "@/pages/formateur/RapportsPage";
import SessionSupermarket from "@/pages/formateur/SessionSupermarket";
import SuiviDevoirsPage from "@/pages/formateur/SuiviDevoirsPage";
import SuiviAidesPage from "@/pages/formateur/SuiviAidesPage";
import SignalementsPage from "@/pages/formateur/SignalementsPage";
import DevoirsFormateur from "@/pages/formateur/DevoirsFormateur";
import AccessRequests from "@/pages/formateur/AccessRequests";
import TestResultats from "@/pages/formateur/TestResultats";
import TestResultatDetail from "@/pages/formateur/TestResultatDetail";
import TestResultatGroupes from "@/pages/formateur/TestResultatGroupes";
import TestPositionnement from "@/pages/eleve/TestPositionnement";
import PositionnementPassation from "@/pages/eleve/PositionnementPassation";
import PositionnementResultat from "@/pages/eleve/PositionnementResultat";
import RessourcesPage from "@/pages/formateur/RessourcesPage";
import PedagogicalSourcesPage from "@/pages/formateur/PedagogicalSourcesPage";
import StudioAudioPage from "@/pages/formateur/StudioAudioPage";
import StudioAudioWizardPage from "@/pages/formateur/StudioAudioWizardPage";
import BanqueActivites from "@/pages/formateur/BanqueActivites";
import BilansAtelierPage from "@/pages/formateur/BilansAtelierPage";
import PositionnementPage from "@/pages/formateur/PositionnementPage";
import PlayExercise from "@/pages/PlayExercise";
import AnalyticsErreursPage from "@/pages/formateur/AnalyticsErreursPage";
import AuthRelayReset from "@/pages/AuthRelayReset";
import SandboxControlPanel from "@/pages/formateur/SandboxControlPanel";
import PreparationExamenHubPage from "@/pages/formateur/PreparationExamenHubPage";
import PreparationCiviquePage from "@/pages/formateur/PreparationCiviquePage";
import FicheEleveIpePage from "@/pages/formateur/FicheEleveIpePage";
import FicheGroupeIpePage from "@/pages/formateur/FicheGroupeIpePage";
import ProductionParcours from "@/pages/formateur/ProductionParcours";
import S01DemoPage from "@/pages/S01DemoPage";

const queryClient = new QueryClient();

function EleveFicheRedirect() {
  const { eleveId } = useParams<{ eleveId: string }>();
  return <Navigate to={`/formateur/preparation-examen/eleve/${eleveId}`} replace />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <SandboxProvider>
        <TooltipProvider>
        <Toaster />
        <Sonner />
        <HashRouter>
          {isSandboxEmbed() ? (
            <SandboxEmbedBootstrap>
              <Routes>
                <Route
                  path="/eleve"
                  element={
                    <ProtectedRoute requiredRole="eleve">
                      <HomeworkConsentProvider><EleveLayout /></HomeworkConsentProvider>
                    </ProtectedRoute>
                  }
                >
                  <Route path="acces-limite" element={<AccesLimite />} />
                  <Route path="profil" element={<EleveProfil />} />
                  <Route index element={<AIConsentRequiredRoute><EleveDashboard /></AIConsentRequiredRoute>} />
                  <Route path="ma-seance" element={<AIConsentRequiredRoute><MaSeance /></AIConsentRequiredRoute>} />
                  <Route path="mes-seances" element={<AIConsentRequiredRoute><MesSeances /></AIConsentRequiredRoute>} />
                  {/* Ancienne page séparée : redirigée, jamais rendue côté apprenant
                      (relecture indépendante, point 6). Reste un outil formateur
                      via /formateur/parcours/:sessionCode/exercices-interactifs. */}
                  <Route path="exercices-interactifs/s01" element={<Navigate to="/eleve/seances/S01" replace />} />
                  <Route path="seances/:sessionCode" element={<AIConsentRequiredRoute><SeanceApprenant /></AIConsentRequiredRoute>} />
                  <Route path="test-positionnement" element={<AIConsentRequiredRoute><TestPositionnement /></AIConsentRequiredRoute>} />
                  <Route path="test-positionnement/passer/:token" element={<PositionnementPassation />} />
                  <Route path="test-positionnement/resultat/:attemptId" element={<PositionnementResultat />} />
                  <Route path="devoirs" element={<EleveDevoirs />} />
                  <Route path="carnet" element={<AIConsentRequiredRoute><CarnetMots /></AIConsentRequiredRoute>} />
                  <Route path="bilan/:sessionId" element={<AIConsentRequiredRoute><BilanSeance /></AIConsentRequiredRoute>} />
                  <Route path="bilan-fin/:sessionId" element={<AIConsentRequiredRoute><BilanFinSeance /></AIConsentRequiredRoute>} />
                  <Route path="exercices-seance/:sessionId" element={<AIConsentRequiredRoute><BilanSeance /></AIConsentRequiredRoute>} />
                  <Route path="bilan-test/:testId" element={<AIConsentRequiredRoute><BilanTestPassation /></AIConsentRequiredRoute>} />
                  <Route path="bilan-devoirs/:bilanId" element={<AIConsentRequiredRoute><BilanDevoirs /></AIConsentRequiredRoute>} />
                  <Route path="devoirs/:devoirId" element={<WrittenHomeworkRoute><DevoirPassation /></WrittenHomeworkRoute>} />
                  <Route path="progression" element={<AIConsentRequiredRoute><EleveProgression /></AIConsentRequiredRoute>} />
                </Route>
                <Route path="*" element={<Navigate to="/eleve" replace />} />
              </Routes>
            </SandboxEmbedBootstrap>
          ) : (
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Index />} />
            <Route path="/legal" element={<Legal />} />
            <Route path="/eleve/login" element={<LoginEleve />} />
            <Route path="/formateur/login" element={<LoginFormateur />} />
            {/* Admin route intentionally omitted until a dashboard exists */}
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/play/:token" element={<PlayExercise />} />
            <Route path="/auth/relay-reset" element={<AuthRelayReset />} />
            <Route path="/demo/s01" element={<S01DemoPage />} />
            <Route path="/sandbox" element={<Navigate to="/formateur/sandbox" replace />} />

            {/* Formateur routes */}
            <Route
              path="/formateur"
              element={
                <ProtectedRoute requiredRole="formateur">
                  <FormateurLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<FormateurDashboardV2 />} />
              <Route path="dashboard-legacy" element={<FormateurDashboard />} />

              <Route path="groupes" element={<GroupesPage />} />
              <Route path="seances" element={<SeancesPage />} />
              <Route path="seances/:id/pilote" element={<SessionPilot />} />
              <Route path="seances/:id/bilan" element={<SessionBilan />} />
              <Route path="sequences/new" element={<SequenceBuilder />} />
              <Route path="eleves/:eleveId" element={<EleveDetail />} />
              <Route path="exercices" element={<ExercicesPage />} />
              <Route path="monitoring" element={<MonitoringPage />} />
              <Route path="suivi-direct" element={<SuiviDirectClasse />} />
              <Route path="tests" element={<TestsEntreePage />} />
              <Route path="import-programme" element={<ImportProgramme />} />
              <Route path="parcours" element={<ParcoursPage />} />
              <Route path="parcours/:sessionCode/documents" element={<SessionDocumentsPage />} />
              <Route path="parcours/:sessionCode/exercices-interactifs" element={<S01InteractiveExercises />} />
              <Route path="parcours/:parcoursId" element={<ParcoursDetail />} />
              <Route path="production-parcours" element={<ProductionParcours />} />
              <Route path="rapports" element={<RapportsPage />} />
              <Route path="suivi-devoirs" element={<SuiviDevoirsPage />} />
              <Route path="suivi-aides" element={<SuiviAidesPage />} />
              <Route path="signalements" element={<SignalementsPage />} />
              <Route path="devoirs" element={<DevoirsFormateur />} />
              <Route path="session-builder" element={<SessionSupermarket />} />
              <Route path="demandes" element={<AccessRequests />} />
              <Route path="test-resultats" element={<TestResultats />} />
              <Route path="test-resultats/groupes" element={<TestResultatGroupes />} />
              <Route path="test-resultats/:apprenantId" element={<TestResultatDetail />} />
              <Route path="ressources" element={<RessourcesPage />} />
              <Route path="sources-pedagogiques" element={<PedagogicalSourcesPage />} />
              <Route path="studio-audio" element={<StudioAudioPage />} />
              <Route path="studio-audio/:sourceId" element={<StudioAudioWizardPage />} />
              <Route path="intervention" element={<InterventionRapidePage />} />
              <Route path="bibliotheque-interventions" element={<BibliothequeInterventions />} />
              <Route path="banque-activites" element={<BanqueActivites />} />
              <Route path="bilans-atelier" element={<BilansAtelierPage />} />
              <Route path="positionnement" element={<PositionnementPage />} />
              <Route path="analytics-erreurs" element={<AnalyticsErreursPage />} />
              <Route path="preparation-examen" element={<PreparationExamenHubPage />} />
              <Route path="preparation-civique" element={<PreparationCiviquePage />} />
              <Route path="preparation-examen/eleve/:eleveId" element={<FicheEleveIpePage />} />
              <Route path="preparation-examen/groupe/:groupeId" element={<FicheGroupeIpePage />} />
              <Route
                path="eleves/:eleveId/fiche"
                element={<EleveFicheRedirect />}
              />
              <Route path="parametres" element={<Parametres />} />
              <Route path="sandbox" element={<SandboxControlPanel />} />
            </Route>

            {/* Élève routes */}
            <Route
              path="/eleve"
              element={
                <ProtectedRoute requiredRole="eleve">
                  <HomeworkConsentProvider><EleveLayout /></HomeworkConsentProvider>
                </ProtectedRoute>
              }
            >
              {/* Routes accessibles sans double consentement IA + voix */}
              <Route path="acces-limite" element={<AccesLimite />} />
              <Route path="profil" element={<EleveProfil />} />

              {/* Routes pédagogiques : double consentement requis */}
              <Route index element={<AIConsentRequiredRoute><EleveDashboard /></AIConsentRequiredRoute>} />
              <Route path="ma-seance" element={<AIConsentRequiredRoute><MaSeance /></AIConsentRequiredRoute>} />
              <Route path="mes-seances" element={<AIConsentRequiredRoute><MesSeances /></AIConsentRequiredRoute>} />
              <Route path="exercices-interactifs/s01" element={<Navigate to="/eleve/seances/S01" replace />} />
              <Route path="seances/:sessionCode" element={<AIConsentRequiredRoute><SeanceApprenant /></AIConsentRequiredRoute>} />
              <Route path="test-positionnement" element={<AIConsentRequiredRoute><TestPositionnement /></AIConsentRequiredRoute>} />
              <Route path="test-positionnement/passer/:token" element={<PositionnementPassation />} />
              <Route path="test-positionnement/resultat/:attemptId" element={<PositionnementResultat />} />
              <Route path="devoirs" element={<EleveDevoirs />} />
              <Route path="carnet" element={<AIConsentRequiredRoute><CarnetMots /></AIConsentRequiredRoute>} />
              <Route path="bilan/:sessionId" element={<AIConsentRequiredRoute><BilanSeance /></AIConsentRequiredRoute>} />
              <Route path="bilan-fin/:sessionId" element={<AIConsentRequiredRoute><BilanFinSeance /></AIConsentRequiredRoute>} />
              <Route path="exercices-seance/:sessionId" element={<AIConsentRequiredRoute><BilanSeance /></AIConsentRequiredRoute>} />
              <Route path="bilan-test/:testId" element={<AIConsentRequiredRoute><BilanTestPassation /></AIConsentRequiredRoute>} />
              <Route path="bilan-devoirs/:bilanId" element={<AIConsentRequiredRoute><BilanDevoirs /></AIConsentRequiredRoute>} />
              <Route path="devoirs/:devoirId" element={<WrittenHomeworkRoute><DevoirPassation /></WrittenHomeworkRoute>} />
              <Route path="progression" element={<AIConsentRequiredRoute><EleveProgression /></AIConsentRequiredRoute>} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
          )}
        </HashRouter>
        </TooltipProvider>
      </SandboxProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
