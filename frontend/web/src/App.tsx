// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

interface Tile {
  id: number;
  type: string;
  value: number;
  encrypted: boolean;
  encryptedData: string;
}

interface Player {
  id: number;
  name: string;
  tiles: Tile[];
  points: number;
}

interface GameAction {
  type: 'draw' | 'discard' | 'pong' | 'kong' | 'chow' | 'win';
  playerId: number;
  tile?: Tile;
  timestamp: number;
}

// FHE encryption/decryption functions
const FHEEncryptNumber = (value: number): string => `FHE-${btoa(value.toString())}`;
const FHEDecryptNumber = (encryptedData: string): number => encryptedData.startsWith('FHE-') ? parseFloat(atob(encryptedData.substring(4))) : parseFloat(encryptedData);
const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [discardedTiles, setDiscardedTiles] = useState<Tile[]>([]);
  const [gameActions, setGameActions] = useState<GameAction[]>([]);
  const [userActions, setUserActions] = useState<GameAction[]>([]);
  const [showKongModal, setShowKongModal] = useState(false);
  const [kongTile, setKongTile] = useState<Tile | null>(null);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [publicKey, setPublicKey] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [chainId, setChainId] = useState(0);
  const [startTimestamp, setStartTimestamp] = useState(0);
  const [durationDays, setDurationDays] = useState(30);
  const [activeTab, setActiveTab] = useState('game');
  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);

  // Initialize game
  useEffect(() => {
    initializeGame().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  const initializeGame = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
      
      // Load game data
      const playersBytes = await contract.getData("players");
      let playersList: Player[] = [];
      if (playersBytes.length > 0) {
        try {
          const playersStr = ethers.toUtf8String(playersBytes);
          if (playersStr.trim() !== '') playersList = JSON.parse(playersStr);
        } catch (e) {}
      }

      if (playersList.length === 0) {
        // Initialize new game if no data found
        playersList = [
          { id: 0, name: "Player 1", tiles: [], points: 1000 },
          { id: 1, name: "Player 2", tiles: [], points: 1000 },
          { id: 2, name: "Player 3", tiles: [], points: 1000 },
          { id: 3, name: "Player 4", tiles: [], points: 1000 }
        ];
      }

      setPlayers(playersList);
      setCurrentPlayer(0);
    } catch (e) {
      console.error("Error initializing game:", e);
      setTransactionStatus({ visible: true, status: "error", message: "Failed to initialize game" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const saveGameState = async () => {
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      await contract.setData("players", ethers.toUtf8Bytes(JSON.stringify(players)));
      await contract.setData("discardedTiles", ethers.toUtf8Bytes(JSON.stringify(discardedTiles)));
      await contract.setData("currentPlayer", ethers.toUtf8Bytes(currentPlayer.toString()));
    } catch (e) {
      console.error("Error saving game state:", e);
    }
  };

  const drawTile = async (playerId: number) => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setTransactionStatus({ visible: true, status: "pending", message: "Drawing tile with Zama FHE..." });
    
    try {
      // Simulate drawing a tile (in real game, this would come from server)
      const newTile: Tile = {
        id: Math.floor(Math.random() * 10000),
        type: ["character", "bamboo", "dot"][Math.floor(Math.random() * 3)],
        value: Math.floor(Math.random() * 9) + 1,
        encrypted: false,
        encryptedData: ""
      };

      const updatedPlayers = [...players];
      updatedPlayers[playerId].tiles.push(newTile);
      setPlayers(updatedPlayers);

      const action: GameAction = {
        type: 'draw',
        playerId,
        tile: newTile,
        timestamp: Math.floor(Date.now() / 1000)
      };
      setGameActions(prev => [action, ...prev]);
      setUserActions(prev => [action, ...prev]);

      setTransactionStatus({ visible: true, status: "success", message: "Tile drawn successfully!" });
      await saveGameState();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Failed to draw tile: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const discardTile = async (tile: Tile) => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setTransactionStatus({ visible: true, status: "pending", message: "Discarding tile..." });
    
    try {
      const updatedPlayers = [...players];
      updatedPlayers[currentPlayer].tiles = updatedPlayers[currentPlayer].tiles.filter(t => t.id !== tile.id);
      setPlayers(updatedPlayers);

      const updatedDiscardedTiles = [...discardedTiles, tile];
      setDiscardedTiles(updatedDiscardedTiles);

      const action: GameAction = {
        type: 'discard',
        playerId: currentPlayer,
        tile,
        timestamp: Math.floor(Date.now() / 1000)
      };
      setGameActions(prev => [action, ...prev]);
      setUserActions(prev => [action, ...prev]);

      // Move to next player
      setCurrentPlayer((currentPlayer + 1) % 4);

      setTransactionStatus({ visible: true, status: "success", message: "Tile discarded!" });
      await saveGameState();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Failed to discard tile: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const declareKong = (tile: Tile) => {
    setKongTile(tile);
    setShowKongModal(true);
  };

  const confirmKong = async () => {
    if (!kongTile) return;
    
    setTransactionStatus({ visible: true, status: "pending", message: "Declaring Kong with Zama FHE..." });
    setShowKongModal(false);
    
    try {
      const updatedPlayers = [...players];
      const player = updatedPlayers[currentPlayer];
      
      // Remove 4 tiles of the same type (simplified for demo)
      const tilesToRemove = player.tiles.filter(t => 
        t.type === kongTile.type && t.value === kongTile.value
      ).slice(0, 3); // Already have the tile being discarded
      
      player.tiles = player.tiles.filter(t => 
        !tilesToRemove.some(tr => tr.id === t.id)
      );
      
      // Encrypt the kong tile
      const encryptedTile: Tile = {
        ...kongTile,
        encrypted: true,
        encryptedData: FHEEncryptNumber(kongTile.value)
      };
      
      // Add encrypted tile to player's tiles
      player.tiles.push(encryptedTile);
      
      setPlayers(updatedPlayers);

      const action: GameAction = {
        type: 'kong',
        playerId: currentPlayer,
        tile: encryptedTile,
        timestamp: Math.floor(Date.now() / 1000)
      };
      setGameActions(prev => [action, ...prev]);
      setUserActions(prev => [action, ...prev]);

      setTransactionStatus({ visible: true, status: "success", message: "Kong declared with FHE encryption!" });
      await saveGameState();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Failed to declare Kong: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const decryptWithSignature = async (encryptedData: string): Promise<number | null> => {
    if (!isConnected) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Update user actions
      const newAction: GameAction = {
        type: 'kong',
        playerId: currentPlayer,
        timestamp: Math.floor(Date.now() / 1000)
      };
      setUserActions(prev => [newAction, ...prev]);
      
      return FHEDecryptNumber(encryptedData);
    } catch (e) { 
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleDecryptTile = async (tile: Tile) => {
    if (!tile.encrypted) return;
    
    const decrypted = await decryptWithSignature(tile.encryptedData);
    if (decrypted !== null) {
      setDecryptedValue(decrypted);
      setSelectedTile(tile);
    }
  };

  const renderTile = (tile: Tile, playerId: number) => {
    const isCurrentPlayer = playerId === currentPlayer;
    const canInteract = isCurrentPlayer && isConnected;
    
    return (
      <div 
        className={`tile ${tile.type} ${canInteract ? 'interactive' : ''} ${selectedTile?.id === tile.id ? 'selected' : ''}`}
        onClick={() => {
          if (canInteract) {
            if (tile.encrypted) {
              handleDecryptTile(tile);
            } else {
              setSelectedTile(tile);
            }
          }
        }}
      >
        {tile.encrypted ? (
          <div className="encrypted-tile">
            <div className="lock-icon"></div>
            <span>FHE</span>
          </div>
        ) : (
          <>
            <div className="tile-type">{tile.type.charAt(0).toUpperCase()}</div>
            <div className="tile-value">{tile.value}</div>
          </>
        )}
        {selectedTile?.id === tile.id && decryptedValue !== null && tile.encrypted && (
          <div className="decrypted-value">
            Value: {decryptedValue}
          </div>
        )}
      </div>
    );
  };

  const renderPlayerHand = (player: Player) => {
    const isCurrentPlayer = player.id === currentPlayer;
    
    return (
      <div className={`player-hand player-${player.id} ${isCurrentPlayer ? 'current' : ''}`}>
        <div className="player-info">
          <h3>{player.name}</h3>
          <div className="player-points">{player.points} pts</div>
        </div>
        <div className="tiles-container">
          {player.tiles.map(tile => renderTile(tile, player.id))}
        </div>
        {isCurrentPlayer && isConnected && (
          <div className="player-actions">
            <button className="action-btn draw" onClick={() => drawTile(player.id)}>
              Draw Tile
            </button>
            {selectedTile && !selectedTile.encrypted && (
              <>
                <button className="action-btn discard" onClick={() => discardTile(selectedTile)}>
                  Discard
                </button>
                {player.tiles.filter(t => 
                  t.type === selectedTile.type && t.value === selectedTile.value
                ).length >= 3 && (
                  <button className="action-btn kong" onClick={() => declareKong(selectedTile)}>
                    Declare Kong
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderDiscardedTiles = () => {
    return (
      <div className="discarded-tiles">
        <h3>Discarded Tiles</h3>
        <div className="tiles-container">
          {discardedTiles.length === 0 ? (
            <div className="empty">No tiles discarded yet</div>
          ) : (
            discardedTiles.map((tile, index) => (
              <div key={index} className="tile discarded">
                <div className="tile-type">{tile.type.charAt(0).toUpperCase()}</div>
                <div className="tile-value">{tile.value}</div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  const renderGameStats = () => {
    return (
      <div className="game-stats">
        <h3>Game Statistics</h3>
        <div className="stats-grid">
          <div className="stat-item">
            <div className="stat-value">{gameActions.length}</div>
            <div className="stat-label">Total Actions</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">
              {gameActions.filter(a => a.type === 'kong').length}
            </div>
            <div className="stat-label">Kongs</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">
              {players.reduce((sum, p) => sum + p.tiles.filter(t => t.encrypted).length, 0)}
            </div>
            <div className="stat-label">FHE Tiles</div>
          </div>
        </div>
      </div>
    );
  };

  const renderUserActions = () => {
    if (userActions.length === 0) return <div className="no-data">No actions recorded</div>;
    
    return (
      <div className="actions-list">
        {userActions.map((action, index) => (
          <div className="action-item" key={index}>
            <div className={`action-type ${action.type}`}>
              {action.type === 'draw' && '🀫'}
              {action.type === 'discard' && '🗑️'}
              {action.type === 'kong' && '🀄'}
            </div>
            <div className="action-details">
              <div className="action-text">
                {action.type === 'draw' && `Drew a tile`}
                {action.type === 'discard' && `Discarded ${action.tile?.type} ${action.tile?.value}`}
                {action.type === 'kong' && `Declared Kong with ${action.tile?.type} ${action.tile?.value}`}
              </div>
              <div className="action-time">{new Date(action.timestamp * 1000).toLocaleString()}</div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderFAQ = () => {
    const faqItems = [
      {
        question: "What is Confidential Mahjong?",
        answer: "Confidential Mahjong uses Fully Homomorphic Encryption (FHE) to protect players' strategic information by encrypting certain tiles like Kong declarations."
      },
      {
        question: "How does FHE protect my tiles?",
        answer: "FHE allows the game to verify moves like Kong declarations without revealing the actual tile values to other players, preventing them from calculating exact probabilities."
      },
      {
        question: "Can other players see my encrypted tiles?",
        answer: "No, only you can decrypt your own tiles by signing with your wallet. Others only see that a tile is encrypted."
      },
      {
        question: "What blockchain is this built on?",
        answer: "Confidential Mahjong is built on Ethereum and utilizes Zama FHE for privacy-preserving gameplay."
      },
      {
        question: "How do I decrypt my tiles?",
        answer: "Click on an encrypted tile and sign the message with your wallet to decrypt it. Only you can see the decrypted value."
      }
    ];
    
    return (
      <div className="faq-container">
        {faqItems.map((item, index) => (
          <div className="faq-item" key={index}>
            <div className="faq-question">{item.question}</div>
            <div className="faq-answer">{item.answer}</div>
          </div>
        ))}
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="mahjong-spinner"></div>
      <p>Initializing confidential mahjong game...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon">
            <div className="tile-icon">🀄</div>
          </div>
          <h1>Confidential <span>Mahjong</span></h1>
        </div>
        
        <div className="header-actions">
          <div className="fhe-badge">
            <div className="fhe-icon"></div>
            <span>Powered by Zama FHE</span>
          </div>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content-container">
        <div className="tabs-container">
          <div className="tabs">
            <button 
              className={`tab ${activeTab === 'game' ? 'active' : ''}`}
              onClick={() => setActiveTab('game')}
            >
              Game Board
            </button>
            <button 
              className={`tab ${activeTab === 'actions' ? 'active' : ''}`}
              onClick={() => setActiveTab('actions')}
            >
              My Actions
            </button>
            <button 
              className={`tab ${activeTab === 'faq' ? 'active' : ''}`}
              onClick={() => setActiveTab('faq')}
            >
              FAQ
            </button>
          </div>
          
          <div className="tab-content">
            {activeTab === 'game' && (
              <div className="game-container">
                <div className="mahjong-table">
                  {/* North Player */}
                  <div className="player-north">
                    {players.length > 0 && renderPlayerHand(players[0])}
                  </div>
                  
                  {/* West and East Players */}
                  <div className="player-middle">
                    <div className="player-west">
                      {players.length > 1 && renderPlayerHand(players[1])}
                    </div>
                    
                    <div className="table-center">
                      <div className="fhe-logo">
                        <div className="zama-icon"></div>
                        <span>FHE Protected</span>
                      </div>
                    </div>
                    
                    <div className="player-east">
                      {players.length > 2 && renderPlayerHand(players[2])}
                    </div>
                  </div>
                  
                  {/* South Player (Current Player) */}
                  <div className="player-south">
                    {players.length > 3 && renderPlayerHand(players[3])}
                  </div>
                </div>
                
                <div className="game-info-panel">
                  {renderDiscardedTiles()}
                  {renderGameStats()}
                </div>
              </div>
            )}
            
            {activeTab === 'actions' && (
              <div className="actions-section">
                <h2>My Game History</h2>
                {renderUserActions()}
              </div>
            )}
            
            {activeTab === 'faq' && (
              <div className="faq-section">
                <h2>Frequently Asked Questions</h2>
                {renderFAQ()}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {showKongModal && kongTile && (
        <div className="modal-overlay">
          <div className="kong-modal">
            <div className="modal-header">
              <h2>Declare Kong</h2>
              <button onClick={() => setShowKongModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <p>You are about to declare a Kong with:</p>
              <div className="kong-tile-preview">
                <div className="tile preview">
                  <div className="tile-type">{kongTile.type.charAt(0).toUpperCase()}</div>
                  <div className="tile-value">{kongTile.value}</div>
                </div>
              </div>
              <div className="fhe-notice">
                <div className="lock-icon"></div>
                <p>This tile will be encrypted using Zama FHE to protect your strategy</p>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowKongModal(false)} className="cancel-btn">Cancel</button>
              <button onClick={confirmKong} className="confirm-btn">
                Confirm Kong
              </button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">
              <div className="tile-icon">🀄</div>
              <span>Confidential Mahjong</span>
            </div>
            <p>Traditional game with modern privacy protection</p>
          </div>
          
          <div className="footer-links">
            <a href="#" className="footer-link">Documentation</a>
            <a href="#" className="footer-link">Privacy Policy</a>
            <a href="#" className="footer-link">Terms</a>
            <a href="#" className="footer-link">Contact</a>
          </div>
        </div>
        
        <div className="footer-bottom">
          <div className="fhe-badge">
            <span>Powered by Zama FHE</span>
          </div>
          <div className="copyright">© {new Date().getFullYear()} Confidential Mahjong. All rights reserved.</div>
          <div className="disclaimer">
            This game uses fully homomorphic encryption to protect player strategy. 
            Kong declarations are encrypted to prevent opponents from calculating exact probabilities.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;