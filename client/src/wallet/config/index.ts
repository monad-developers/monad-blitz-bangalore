import '@rainbow-me/rainbowkit/styles.css'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { mainnet, polygon, optimism, arbitrum, base, sepolia, monadTestnet } from 'wagmi/chains'


// Define Monad Testnet


export const config = getDefaultConfig({
  appName: 'Pokemon dApp',
  projectId: import.meta.env.VITE_PROJECT_ID, // Get from https://cloud.walletconnect.com
  chains: [mainnet, polygon, optimism, arbitrum, base, sepolia, monadTestnet],
  ssr: false, // If your dApp uses server side rendering (SSR)
})