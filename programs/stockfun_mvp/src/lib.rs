use anchor_lang::prelude::*;

declare_id!("StoCkFuNmvp111111111111111111111111111111111");

const SYMBOL_MAX_LEN: usize = 16;

#[program]
pub mod stockfun_mvp {
    use super::*;

    pub fn initialize_oracle(
        ctx: Context<InitializeOracle>,
        symbol: String,
        price: i64,
    ) -> Result<()> {
        require!(price > 0, StockError::InvalidPrice);

        let oracle = &mut ctx.accounts.oracle;
        oracle.symbol = string_to_symbol(&symbol)?;
        oracle.price = price;
        oracle.last_updated = Clock::get()?.unix_timestamp;
        oracle.authority = ctx.accounts.authority.key();
        oracle.bump = ctx.bumps.oracle;

        Ok(())
    }

    pub fn set_price(ctx: Context<SetPrice>, symbol: String, price: i64) -> Result<()> {
        require!(price > 0, StockError::InvalidPrice);

        let oracle = &mut ctx.accounts.oracle;
        require_keys_eq!(
            oracle.authority,
            ctx.accounts.authority.key(),
            StockError::Unauthorized
        );
        require!(
            oracle.symbol == string_to_symbol(&symbol)?,
            StockError::SymbolMismatch
        );

        oracle.price = price;
        oracle.last_updated = Clock::get()?.unix_timestamp;

        Ok(())
    }

    pub fn open_position(
        ctx: Context<OpenPosition>,
        symbol: String,
        side: PositionSide,
        size: u64,
        position_id: u64,
    ) -> Result<()> {
        require!(size > 0, StockError::InvalidSize);

        let oracle = &ctx.accounts.oracle;
        require!(
            oracle.symbol == string_to_symbol(&symbol)?,
            StockError::SymbolMismatch
        );

        let position = &mut ctx.accounts.position;
        position.owner = ctx.accounts.owner.key();
        position.symbol = oracle.symbol;
        position.side = side;
        position.entry_price = oracle.price;
        position.size = size;
        position.opened_at = Clock::get()?.unix_timestamp;
        position.status = PositionStatus::Open;
        position.closed_price = 0;
        position.pnl_bps = 0;
        position.position_id = position_id;
        position.oracle = oracle.key();
        position.bump = ctx.bumps.position;

        Ok(())
    }

    pub fn close_position(ctx: Context<ClosePosition>) -> Result<()> {
        let oracle = &ctx.accounts.oracle;
        let position = &mut ctx.accounts.position;

        require_keys_eq!(
            position.owner,
            ctx.accounts.owner.key(),
            StockError::Unauthorized
        );
        require!(
            position.status == PositionStatus::Open,
            StockError::PositionAlreadyClosed
        );
        require_keys_eq!(position.oracle, oracle.key(), StockError::SymbolMismatch);
        require!(position.entry_price > 0, StockError::InvalidPrice);

        let current_price = oracle.price;
        let price_delta = current_price
            .checked_sub(position.entry_price)
            .ok_or(StockError::MathOverflow)?;

        let signed_delta = if position.side == PositionSide::Buy {
            price_delta
        } else {
            price_delta
                .checked_mul(-1)
                .ok_or(StockError::MathOverflow)?
        };

        let pnl_bps = signed_delta
            .checked_mul(10_000)
            .ok_or(StockError::MathOverflow)?
            .checked_div(position.entry_price)
            .ok_or(StockError::MathOverflow)?;

        position.status = PositionStatus::Closed;
        position.closed_price = current_price;
        position.pnl_bps = pnl_bps;

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(symbol: String)]
pub struct InitializeOracle<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + OraclePrice::INIT_SPACE,
        seeds = [b"oracle", symbol.as_bytes()],
        bump
    )]
    pub oracle: Account<'info, OraclePrice>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(symbol: String)]
pub struct SetPrice<'info> {
    #[account(mut, seeds = [b"oracle", symbol.as_bytes()], bump = oracle.bump)]
    pub oracle: Account<'info, OraclePrice>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(symbol: String, position_id: u64)]
pub struct OpenPosition<'info> {
    #[account(
        seeds = [b"oracle", symbol.as_bytes()],
        bump = oracle.bump
    )]
    pub oracle: Account<'info, OraclePrice>,
    #[account(
        init,
        payer = owner,
        space = 8 + Position::INIT_SPACE,
        seeds = [b"position", owner.key().as_ref(), &position_id.to_le_bytes()],
        bump
    )]
    pub position: Account<'info, Position>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClosePosition<'info> {
    #[account(mut)]
    pub position: Account<'info, Position>,
    pub oracle: Account<'info, OraclePrice>,
    pub owner: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct OraclePrice {
    #[max_len(SYMBOL_MAX_LEN)]
    pub symbol: Vec<u8>,
    pub price: i64,
    pub last_updated: i64,
    pub authority: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    #[max_len(SYMBOL_MAX_LEN)]
    pub symbol: Vec<u8>,
    pub side: PositionSide,
    pub entry_price: i64,
    pub size: u64,
    pub opened_at: i64,
    pub status: PositionStatus,
    pub closed_price: i64,
    pub pnl_bps: i64,
    pub position_id: u64,
    pub oracle: Pubkey,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum PositionSide {
    Buy,
    Sell,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum PositionStatus {
    Open,
    Closed,
}

#[error_code]
pub enum StockError {
    #[msg("Only authority can update price")]
    Unauthorized,
    #[msg("Symbol does not match")]
    SymbolMismatch,
    #[msg("Price must be positive")]
    InvalidPrice,
    #[msg("Size must be positive")]
    InvalidSize,
    #[msg("Position is already closed")]
    PositionAlreadyClosed,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Symbol too long")]
    SymbolTooLong,
}

fn string_to_symbol(symbol: &str) -> Result<Vec<u8>> {
    let trimmed = symbol.trim().to_uppercase();
    require!(trimmed.len() <= SYMBOL_MAX_LEN, StockError::SymbolTooLong);
    Ok(trimmed.into_bytes())
}
