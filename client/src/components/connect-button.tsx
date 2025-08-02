import React, { useState } from 'react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { 
  useAccount, 
  useBalance, 
  useSendTransaction,
  useWaitForTransactionReceipt,
  useSwitchChain
} from 'wagmi'
import { parseEther, formatEther } from 'viem'
import { monadTestnet } from 'viem/chains'
import { RainbowProvider } from '../wallet/provider'

export function RainbowWallet() {
 

  return (
    <RainbowProvider>
      <ConnectButton />
    </RainbowProvider>
  )
}