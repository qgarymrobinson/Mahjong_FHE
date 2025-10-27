# Confidential Mahjong (Partial Hand Encryption) 🎴

Confidential Mahjong harnesses **Zama's Fully Homomorphic Encryption technology** to revolutionize the way players engage with the beloved game of Mahjong. This innovative approach allows players to encrypt their hands partially, ensuring that strategic moves remain concealed from opponents, thereby preserving the player's tactical edge in a competitive environment.

## The Challenge of Strategy in Mahjong 🤔

In traditional Mahjong, players can easily deduce information about opponents' hands based on discarded tiles and actions taken during the game. This transparency can lead to unfair advantages and compromises the strategic depth that makes Mahjong so captivating. Players can calculate the likelihood of drawing specific tiles with ease, making it challenging to keep strategies hidden and maintain a level playing field.

## FHE: The Game-Changer 🔐

By implementing **Fully Homomorphic Encryption (FHE)** through **Zama's open-source libraries**, Confidential Mahjong addresses this issue head-on. The project encrypts specific tiles in a player's hand, such as those involved in "kan" (dark melds), making it impossible for opponents to accurately assess the remaining tiles in play. This added layer of confidentiality transforms the gameplay experience, allowing for deeper strategies and maintaining the privacy of player hands while still enabling necessary interactions.

Key components of Zama's technology, such as **Concrete** and the **zama-fhe SDK**, enable secure computations on encrypted data, allowing for real-time game interactions without compromising the confidentiality of the players' strategies. 

## Core Functionalities 🚀

- **Encrypted Player Hands:** Players can partially encrypt their tiles, specifically those involved in "kan" moves, to protect their strategic intentions from opponents.
- **Interaction Verification:** The logic for actions such as "chi," "pon," and "winning" requires interaction with encrypted hands to ensure fair gameplay.
- **Secret Protection:** Players' hand configurations remain shielded, making it nearly impossible for opponents to deduce their strategies.
- **Enhanced Difficulty for Counting:** By encrypting key details, calculating potential outcomes becomes significantly more complex for opponents, enhancing the challenge of the game.

## Technology Stack 🛠️

This project utilizes a robust technology stack, centered around Zama's tools:
- **Zama FHE SDK (zama-fhe SDK)**
- **Node.js**
- **Hardhat** for development and testing
- **Solidity** for smart contract implementations
- **React.js** or any preferred front-end technology for UI development

## Project Structure 📁

Explore the project directory layout below, which helps navigate the essential components of Confidential Mahjong:

```
Confidential_Mahjong/
│
├── contracts/
│   └── Mahjong_FHE.sol      # Smart contract for the Mahjong game
│
├── src/
│   ├── index.js             # Entry point for the application
│   ├── App.js               # Main application component
│   └── styles.css           # Styling for the application UI
│
├── tests/
│   └── Mahjong_FHE_test.js  # Test scripts for validating smart contract functionality
│
├── package.json              # Project metadata and dependencies
└── README.md                 # Documentation for the project
```

## Installation Guide ⚙️

To set up the Confidential Mahjong project locally, please follow these steps:

1. **Download the project files** to your local machine (ensure you avoid using `git clone`).
2. Navigate to the project directory in your terminal.
3. Make sure you have **Node.js** installed on your machine. If not, download and install it from the official site.
4. Install project dependencies using npm:

   ```bash
   npm install
   ```

   This command will fetch all necessary packages, including the Zama FHE libraries.

## Build & Run Instructions 🏗️

Once you have set up the project, compile the smart contracts and run the application using the following commands:

1. Compile the smart contracts:

   ```bash
   npx hardhat compile
   ```

2. Run the tests to ensure everything is functioning correctly:

   ```bash
   npx hardhat test
   ```

3. Launch the application:

   ```bash
   npx hardhat run scripts/deploy.js --network localhost
   ```

4. Open your browser and navigate to `http://localhost:3000` (or the port specified in your configuration) to play the game and experience the security of encrypted Mahjong! 

## Acknowledgements 🙏

**Powered by Zama** - We extend our heartfelt gratitude to the Zama team for their pioneering contributions to scalable and secure confidential computing. Their open-source tools and resources have made it possible to bring captivating and secure blockchain applications like Confidential Mahjong to life.

For those looking to enhance their gameplay experience while ensuring privacy and strategy remain intact, Confidential Mahjong offers a unique solution that combines traditional gaming with cutting-edge cryptography. Get ready to dive into a world where strategy meets secrecy!
