import React from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { RealmProvider } from "../../../context/RealmContext";
import { fetchConfig, parseConfiguration } from "../../../config";
import { useEffect } from "react";

const Bot = React.lazy(() =>
  import(/* webpackIgnore: true */ "@tb/chatBot-ui").then(module => ({ default: module.Bot }))
);


export default function Layout({
  children,
  navigation,
  onNavigate,
  currentPath,
  onLogout,
  toolName,
  userRole,
  addTeam,
  teams,
  onTeamSelect,
  onAddTeam,
  showVersionsFooter = false,
  version,
  isOverlay = false
}) {
  console.log("navigation", navigation);
  const [isChatBot, setIsChatBot] = React.useState(false);
  const parsedConfigData = async () => {
    try {
      let configData;
      configData = await fetchConfig();
      const products = parseConfiguration(configData, []);
      const chatBotObj = Array.isArray(products)
        ? products.find((item) => item.chatBot !== undefined || item.chatbot !== undefined)
        : undefined;
      setIsChatBot(chatBotObj?.chatBot === '1' || chatBotObj?.chatbot === '1');
    } catch (error) {
      console.error("Error parsing config data:", error);
    }
  }

  

  useEffect(() => {
    parsedConfigData();
  }, [])



  return (
    <RealmProvider>
      <div className="flex h-screen bg-gray-50 dark:bg-gray-900 min-h-screen relative" id="layout-container">
        <Sidebar
          toolName={toolName || "tbPAM"}
          navigation={navigation || []}
          onNavigate={onNavigate}
          currentPath={currentPath}
          userRole={userRole}
          addTeam={addTeam}
          teams={teams}
          onTeamSelect={onTeamSelect}
          onAddTeam={onAddTeam}
          showVersionsFooter={showVersionsFooter}
          version={version}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header onNavigate={onNavigate} onLogout={onLogout} />
          <main id="scroll-container" className="flex-1 overflow-y-auto  ">
            <div
              className={`${isOverlay ? '' : 'p-6'} h-min-screen bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700`}
            >
              {children}
            </div>
          </main>
        </div>
        {isChatBot && (
          <React.Suspense >
            <Bot />
          </React.Suspense>
        )}
      </div>

    </RealmProvider>
  );
}
